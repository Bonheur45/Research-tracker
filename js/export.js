/*
 * export.js — "Print" feature: downloads the research groups as
 *   1. Research Details Class of 2027.xlsx  (Excel: record keeping and future updates)
 *   2. Research Details Class of 2027.pdf   (A4 PDF: printing, filing and sharing; one group per page)
 *
 * Everything happens in the browser from the groups the page has ALREADY loaded (Dashboard.getGroups()).
 * Nothing is sent anywhere, nothing is written to the Sheet, and no backend change is needed.
 *
 * Only these facts are exported: group number, research topic, team leader (name, reg. no., email, phone),
 * the other members (name, reg. no.) and the proposed supervisor (name, email, phone).
 * Readiness, pending suggestions, comments, IDs, versions and approval data are never read here.
 *
 * Text is never edited. The only change is the one the page itself already makes when it shows the same text:
 * invisible characters are dropped and runs of spaces / line breaks inside a value become one space. A blank value is shown as "Not provided".
 *
 * The two libraries (ExcelJS, jsPDF + AutoTable) live in js/vendor/ and are loaded only when a file is requested.
 * Scripts come from this site only, as the Content Security Policy requires.
 *
 * Browser: window.Export. Node (tests): module.exports. Same code, same output.
 */
(function () {
  "use strict";

  const ROOT = typeof window !== "undefined" ? window : globalThis;

  const TITLE = "Research Details Class of 2027";                // the current cohort's title, unchanged
  // Cohort Stage 2A: another cohort is titled with its own name, so a 2028 export never says "Class of 2027".
  //   current cohort:  title "Research Details Class of 2027" (unchanged), sheet tab = the title, file "Research Details Class of 2027.xlsx"
  //   another cohort:  title "<name> - Research Details", sheet tab = the name, file "<name> - Research Details.xlsx"
  // Before the name is known (or if it could not be fetched) the label is "Cohort <ID>". The Excel sheet name is 31 characters at most and holds none of [ ] * ? / \ :,
  // and a file name holds no character a file name cannot hold, so no cohort name can break a download.
  function cohortLabel() {
    const cur = ROOT.Cohort;
    if (!cur || cur.isCurrent()) return null;
    return String(cur.name() || ("Cohort " + cur.id())).replace(/\s+/g, " ").trim() || ("Cohort " + cur.id());
  }
  function titleNow() { const l = cohortLabel(); return l === null ? TITLE : l + " - Research Details"; }
  function sheetNameNow() { const l = cohortLabel(); return l === null ? TITLE : (l.replace(/[\[\]*?\/\\:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31).trim() || "Research Details"); }
  function fileBaseNow() { const t = titleNow(); return t === TITLE ? t : (t.replace(/[\u0000-\u001f<>:"\/\\|?*]/g, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "").slice(0, 100).trim() || "Research Details"); }
  const APP_NAME = "Research Details Tracker";
  const NOT_PROVIDED = "Not provided";
  const MEMBER_CHUNK = 20;                                         // members per pair of Excel columns (keeps every row under Excel's 409-point limit)
  const NO_OTHER_MEMBERS = "No other members listed";

  /* ============================================================================================
   * 1. THE RECORDS (pure functions: the same list feeds both files)
   * ========================================================================================== */

  const INVISIBLE = /[​-‏⁠-⁤﻿‪-‮­]/g;     // same set the page removes before showing text
  const ODD_SPACES = /[   ]/g;

  /* One line of text: invisible characters dropped, any run of white space (including line breaks) becomes one space. */
  function line(v) {
    return String(v == null ? "" : v).replace(INVISIBLE, "").replace(ODD_SPACES, " ").replace(/\s+/g, " ").trim();
  }

  function groupNumberOf(group) {
    const m = /^RG-0*(\d+)$/.exec(String(group.groupId || ""));
    if (m) return Number(m[1]);
    return Number.isFinite(Number(group.groupNumber)) && group.groupNumber ? Number(group.groupNumber) : null;
  }

  /*
   * groups: the array the page loaded (shape of the list action). Returns one record per group, in Group number order.
   * Team leader   = the group's own leader record (name, reg. no., email, phone), exactly as stored.
   * Other members = every ACTIVE member listed for the group, in the stored order, except the one who IS the team leader:
   *                 the member flagged isLeader or, when none is flagged, the member whose registration number equals the leader's.
   * No fixed number of members is assumed.
   */
  function buildRecords(groups) {
    const list = (Array.isArray(groups) ? groups : []).map(function (g, i) {
      const leader = g.leader || {};
      const sup = g.supervisor || {};
      const members = (Array.isArray(g.members) ? g.members : []).slice();
      const leaderReg = line(leader.regNo);
      let flagged = members.filter(function (m) { return m && m.isLeader === true; });
      if (!flagged.length && leaderReg) flagged = members.filter(function (m) { return m && line(m.regNo) === leaderReg; }).slice(0, 1);
      const leaderMember = flagged[0] || null;
      const number = groupNumberOf(g);
      return {
        number: number,
        label: number === null ? line(g.groupId) || "Group" : "Group " + number,
        topic: line(g.topic),
        leader: { name: line(leader.name), regNo: leaderReg, email: line(leader.email), phone: line(leader.phone) },
        others: members.filter(function (m) { return m && m !== leaderMember; })
          .map(function (m) { return { name: line(m.name), regNo: line(m.regNo) }; }),
        supervisor: { name: line(sup.name), email: line(sup.email), phone: line(sup.phone) },
        _order: i
      };
    });
    list.sort(function (a, b) {
      if (a.number !== null && b.number !== null && a.number !== b.number) return a.number - b.number;
      if ((a.number === null) !== (b.number === null)) return a.number === null ? 1 : -1;
      return a._order - b._order;
    });
    list.forEach(function (r) { delete r._order; });
    return list;
  }

  const shown = v => v || NOT_PROVIDED;

  function todayText() {
    const d = new Date();
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
  }

  /* ============================================================================================
   * 2. EXCEL
   * ========================================================================================== */

  const NAVY = "FF14284B", GREEN = "FF1E7B57", TINT = "FFEAF4EE", WHITE = "FFFFFFFF", GRID = "FFC9D4CE", MUTED = "FF6B7A74", INK = "FF14284B";

  /* How many display lines a text needs in a column of the given width (Excel width units ≈ characters). Deliberately generous. */
  function linesNeeded(text, width) {
    const per = Math.max(4, Math.floor(width * 0.92));
    return String(text).split("\n").reduce(function (n, para) {
      let count = 1, cur = 0;
      para.split(" ").forEach(function (word) {
        let len = word.length;
        if (len > per) {                                                // a word wider than the column breaks across lines
          if (cur) count++;
          count += Math.ceil(len / per) - 1; cur = len % per || per; return;
        }
        if (!cur) cur = len;
        else if (cur + 1 + len <= per) cur += 1 + len;
        else { count++; cur = len; }
      });
      return n + count;
    }, 0);
  }

  async function buildWorkbook(records) {
    const ExcelJS = ROOT.ExcelJS;
    if (!ExcelJS) throw new Error("The Excel library is not loaded.");
    const wb = new ExcelJS.Workbook();
    wb.creator = APP_NAME; wb.lastModifiedBy = APP_NAME; wb.title = titleNow(); wb.subject = "Research groups, team members and proposed supervisors";
    wb.company = ""; wb.created = new Date(); wb.modified = new Date();

    const ws = wb.addWorksheet(sheetNameNow(), {
      properties: { defaultRowHeight: 18 },
      views: [{ state: "frozen", xSplit: 1, ySplit: 4, topLeftCell: "B5", showGridLines: false, zoomScale: 100 }],
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
        margins: { left: 0.4, right: 0.4, top: 0.6, bottom: 0.6, header: 0.25, footer: 0.25 }, printTitlesRow: "3:4" },
      headerFooter: { oddHeader: "&L&\"Calibri,Bold\"" + titleNow(), oddFooter: "&L" + APP_NAME + "&RPage &P of &N" }
    });

    // Cell text per record. Other members are numbered lines, so the name and registration number on line n belong together.
    // Excel limits a row to 409 points, so a very large group continues in a further pair of columns (MEMBER_CHUNK members per pair).
    const pairs = Math.max(1, Math.ceil(records.reduce(function (n, r) { return Math.max(n, r.others.length); }, 0) / MEMBER_CHUNK));
    const rows = records.map(function (r) {
      const row = {
        number: r.number, label: r.label, topic: shown(r.topic),
        lName: shown(r.leader.name), lReg: shown(r.leader.regNo), lEmail: shown(r.leader.email), lPhone: shown(r.leader.phone),
        sName: shown(r.supervisor.name), sEmail: shown(r.supervisor.email), sPhone: shown(r.supervisor.phone),
        none: !r.others.length,
        miss: { topic: !r.topic, lName: !r.leader.name, lReg: !r.leader.regNo, lEmail: !r.leader.email, lPhone: !r.leader.phone,
          sName: !r.supervisor.name, sEmail: !r.supervisor.email, sPhone: !r.supervisor.phone }
      };
      for (let p = 0; p < pairs; p++) {
        const chunk = r.others.slice(p * MEMBER_CHUNK, (p + 1) * MEMBER_CHUNK);
        row["members" + p] = chunk.length ? chunk.map(function (m, i) { return (p * MEMBER_CHUNK + i + 1) + ". " + shown(m.name); }).join("\n") : (p === 0 ? NO_OTHER_MEMBERS : "");
        row["regs" + p] = chunk.map(function (m, i) { return (p * MEMBER_CHUNK + i + 1) + ". " + shown(m.regNo); }).join("\n");
      }
      return row;
    });

    const COLS = [
      { key: "number", head: "Group Number", min: 11, max: 11, align: "center" },
      { key: "topic", head: "Research Topic", min: 46, max: 64 },
      { key: "lName", head: "Team Leader Name", min: 24, max: 40 },
      { key: "lReg", head: "Leader Registration Number", min: 16, max: 24 },
      { key: "lEmail", head: "Leader Email", min: 28, max: 50 },
      { key: "lPhone", head: "Leader Phone", min: 18, max: 34 }
    ];
    for (let p = 0; p < pairs; p++) {
      COLS.push({ key: "members" + p, head: p ? "Other Team Members (continued)" : "Other Team Members", min: 32, max: 60 });
      COLS.push({ key: "regs" + p, head: p ? "Members' Registration Numbers (continued)" : "Members' Registration Numbers", min: 20, max: 34 });
    }
    COLS.push({ key: "sName", head: "Proposed Supervisor", min: 26, max: 42 }, { key: "sEmail", head: "Supervisor Email", min: 28, max: 50 }, { key: "sPhone", head: "Supervisor Phone", min: 20, max: 34 });
    const widest = function (key) {
      return rows.reduce(function (w, r) { return Math.max(w, String(r[key] == null ? "" : r[key]).split("\n").reduce(function (m, l) { return Math.max(m, l.length); }, 0)); }, 0);
    };
    COLS.forEach(function (c) {
      c.width = c.key === "number" ? c.min : Math.min(c.max, Math.max(c.min, Math.ceil(widest(c.key) * 1.12) + 3));   // fits the longest value when it can; otherwise text wraps
    });
    // Member names and registration numbers sit on matching lines, so the members column is wide enough to keep each name on one line.
    const lastCol = COLS.length;
    ws.columns = COLS.map(function (c) { return { key: c.key, width: c.width }; });

    const thin = { style: "thin", color: { argb: GRID } };
    const border = { top: thin, left: thin, bottom: thin, right: thin };

    // Rows 1-2: title banner
    ws.mergeCells(1, 1, 1, lastCol);
    const t = ws.getCell(1, 1);
    t.value = titleNow(); t.font = { name: "Calibri", size: 20, bold: true, color: { argb: WHITE } };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; t.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    ws.getRow(1).height = 38;
    ws.mergeCells(2, 1, 2, lastCol);
    const s = ws.getCell(2, 1);
    s.value = APP_NAME + "  ·  " + records.length + (records.length === 1 ? " research group" : " research groups") + "  ·  Exported " + todayText();
    s.font = { name: "Calibri", size: 11, color: { argb: WHITE } };
    s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } }; s.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    ws.getRow(2).height = 22;

    // Row 3: section bands; row 4: column headers (the filter row)
    const bands = [[1, 2, "Research Group", NAVY], [3, 6, "Team Leader", GREEN], [7, 6 + 2 * pairs, "Other Team Members", NAVY], [7 + 2 * pairs, lastCol, "Proposed Supervisor", GREEN]];
    bands.forEach(function (b) {
      if (b[1] > b[0]) ws.mergeCells(3, b[0], 3, b[1]);
      const c = ws.getCell(3, b[0]);
      c.value = b[2].toUpperCase(); c.font = { name: "Calibri", size: 10, bold: true, color: { argb: WHITE } };
      for (let col = b[0]; col <= b[1]; col++) { const x = ws.getCell(3, col); x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: b[3] } }; x.border = { left: { style: "thin", color: { argb: WHITE } }, right: { style: "thin", color: { argb: WHITE } } }; }
      c.alignment = { vertical: "middle", horizontal: "center" };
    });
    ws.getRow(3).height = 20;
    COLS.forEach(function (c, i) {
      const cell = ws.getCell(4, i + 1);
      cell.value = c.head; cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: WHITE } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
      cell.alignment = { vertical: "middle", horizontal: c.align || "left", wrapText: true };
      cell.border = { left: { style: "thin", color: { argb: "FF3A5078" } }, right: { style: "thin", color: { argb: "FF3A5078" } } };
    });
    ws.getRow(4).height = 36;

    // Data: one row per group
    rows.forEach(function (r, idx) {
      const rowNo = 5 + idx;
      const row = ws.getRow(rowNo);
      const fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 ? TINT : WHITE } };
      let maxLines = 1;
      COLS.forEach(function (c, i) {
        const cell = row.getCell(i + 1);
        const missing = (r.miss[c.key] === true) || (c.key === "members0" && r.none);
        if (c.key === "number") {
          if (r.number === null) cell.value = r.label; else { cell.value = r.number; cell.numFmt = '"Group "0'; }
          cell.font = { name: "Calibri", size: 12, bold: true, color: { argb: INK } };
        } else {
          cell.value = r[c.key];
          cell.numFmt = "@";                                           // keeps leading zeros and "+" exactly as stored
          cell.font = missing ? { name: "Calibri", size: 11, italic: true, color: { argb: MUTED } }
            : { name: "Calibri", size: 11, bold: c.key === "lName" || c.key === "sName", color: { argb: INK } };
        }
        cell.fill = fill; cell.border = border;
        cell.alignment = { vertical: "top", horizontal: c.align || "left", wrapText: true };
        maxLines = Math.max(maxLines, linesNeeded(String(r[c.key] == null ? "" : r[c.key]), c.width));
      });
      row.height = Math.max(24, Math.min(409, maxLines * 15.5 + 9));
    });

    const lastRow = 4 + Math.max(rows.length, 1);
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: lastRow, column: lastCol } };
    return wb;
  }

  async function makeXlsx(records) {
    const wb = await buildWorkbook(records);
    const buffer = await wb.xlsx.writeBuffer();
    return buffer;
  }

  /* ============================================================================================
   * 3. PDF
   * ========================================================================================== */

  const C = { navy: [20, 40, 75], green: [30, 123, 87], tint: [234, 244, 238], grid: [201, 212, 206], muted: [107, 122, 116], ink: [20, 40, 75], white: [255, 255, 255], soft: [243, 248, 245] };
  const PAGE = { w: 210, h: 297, left: 16, right: 16, top: 25, bottom: 23 };
  PAGE.width = PAGE.w - PAGE.left - PAGE.right;
  const MM = 0.352778;                                             // one point in mm

  function jsPDFClass() {
    const lib = ROOT.jspdf && ROOT.jspdf.jsPDF ? ROOT.jspdf.jsPDF : ROOT.jsPDF;
    if (!lib) throw new Error("The PDF library is not loaded.");
    return lib;
  }

  /* Breaks text into lines no wider than maxW (mm) at the font currently set on the document. Words wrap at spaces;
   * a single word longer than the width (a very long e-mail address) is broken by characters, so nothing runs off the page. */
  function wrapLines(doc, text, maxW) {
    const out = [];
    String(text).split("\n").forEach(function (para) {
      let cur = "";
      para.split(" ").forEach(function (word) {
        let w = word;
        while (doc.getTextWidth(w) > maxW) {                       // too long for one line on its own
          if (cur) { out.push(cur); cur = ""; }
          let cut = w.length - 1;
          while (cut > 1 && doc.getTextWidth(w.slice(0, cut)) > maxW) cut--;
          out.push(w.slice(0, cut)); w = w.slice(cut);
        }
        const test = cur ? cur + " " + w : w;
        if (!cur || doc.getTextWidth(test) <= maxW) cur = test; else { out.push(cur); cur = w; }
      });
      out.push(cur);
    });
    return out;
  }

  function fillRect(doc, x, y, w, h, color, radius) {
    doc.setFillColor(color[0], color[1], color[2]);
    if (radius) doc.roundedRect(x, y, w, h, radius, radius, "F"); else doc.rect(x, y, w, h, "F");
  }

  /* A cell whose text is pre-wrapped to the column width, so a long value can never overflow its cell. */
  function cellOf(doc, text, colWidth, opts) {
    const o = opts || {};
    doc.setFont("helvetica", o.bold ? "bold" : "normal"); doc.setFontSize(o.size || 10);
    const pad = 4 + 4;
    const lines = wrapLines(doc, text, colWidth - pad - 0.6);
    const missing = text === NOT_PROVIDED || text === NO_OTHER_MEMBERS;
    return { content: lines.join("\n"), styles: Object.assign({}, o.bold ? { fontStyle: "bold" } : {}, missing ? { fontStyle: "italic", textColor: C.muted } : {}, o.align ? { halign: o.align } : {}) };
  }

  function drawPage(doc, record, state) {
    // --- group heading ---
    let y = PAGE.top + 1;
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor.apply(doc, C.green);
    doc.text("RESEARCH GROUP", PAGE.left, y + 2, { charSpace: 0.9 });
    doc.setFontSize(30); doc.setTextColor.apply(doc, C.navy);
    doc.text(record.label, PAGE.left, y + 14);
    y += 20;

    // --- research topic panel ---
    const topic = shown(record.topic);
    const missingTopic = !record.topic;
    const size = topic.length <= 150 ? 14 : topic.length <= 260 ? 12.5 : topic.length <= 460 ? 11 : 10;
    const padX = 7, padY = 5.5, inner = PAGE.width - padX - 6;
    doc.setFont("helvetica", missingTopic ? "italic" : "bold"); doc.setFontSize(size);
    const lines = wrapLines(doc, topic, inner);
    const lh = size * MM * 1.4;
    const panelH = padY + 4.2 + lines.length * lh + padY;
    fillRect(doc, PAGE.left, y, PAGE.width, panelH, C.tint, 1.6);
    fillRect(doc, PAGE.left, y, 2.2, panelH, C.green);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor.apply(doc, C.green);
    doc.text("RESEARCH TOPIC", PAGE.left + padX, y + padY + 1.6, { charSpace: 0.9 });
    doc.setFont("helvetica", missingTopic ? "italic" : "bold"); doc.setFontSize(size);
    if (missingTopic) doc.setTextColor.apply(doc, C.muted); else doc.setTextColor.apply(doc, C.navy);
    lines.forEach(function (l, i) { doc.text(l, PAGE.left + padX, y + padY + 4.2 + (i + 0.78) * lh); });
    y += panelH + 9;

    const labelW = 46, valueW = PAGE.width - labelW;
    const common = function (extra) {
      return Object.assign({
        theme: "grid", margin: { left: PAGE.left, right: PAGE.right, top: PAGE.top - 1, bottom: PAGE.bottom }, tableWidth: PAGE.width,
        styles: { font: "helvetica", fontSize: 10, textColor: C.ink, lineColor: C.grid, lineWidth: 0.2, cellPadding: { top: 2.6, bottom: 2.6, left: 4, right: 4 }, valign: "middle", overflow: "linebreak" },
        headStyles: { fontStyle: "bold", fontSize: 10.5, textColor: C.white, halign: "left" },
        didDrawPage: function () { state.pages[doc.getNumberOfPages()] = state.current; }
      }, extra);
    };

    const detailTable = function (title, rows, color) {
      const body = rows.map(function (r) {
        return [{ content: r[0], styles: { fontStyle: "bold", textColor: C.muted, fillColor: C.soft, fontSize: 9.5 } }, cellOf(doc, r[1], valueW, { bold: r[2] })];
      });
      doc.autoTable(common({
        startY: y, pageBreak: "avoid", head: [[{ content: title, colSpan: 2, styles: { fillColor: color } }]], body: body,
        columnStyles: { 0: { cellWidth: labelW }, 1: { cellWidth: valueW } }
      }));
      y = doc.lastAutoTable.finalY + 9;
    };

    // --- team leader ---
    detailTable("TEAM LEADER", [
      ["Full name", shown(record.leader.name), true], ["Registration number", shown(record.leader.regNo)],
      ["Email address", shown(record.leader.email)], ["Phone number", shown(record.leader.phone)]
    ], C.green);

    // --- other members (numbered; any number; continues on the next page if it must) ---
    const numW = 14, regW = 52, nameW = PAGE.width - numW - regW;
    const memberRows = record.others.length
      ? record.others.map(function (m, i) {
        return [{ content: String(i + 1), styles: { halign: "center", textColor: C.muted } }, cellOf(doc, shown(m.name), nameW, { bold: false }), cellOf(doc, shown(m.regNo), regW)];
      })
      : [[{ content: NO_OTHER_MEMBERS, colSpan: 3, styles: { fontStyle: "italic", textColor: C.muted } }]];
    doc.autoTable(common({
      startY: y, rowPageBreak: "avoid", showHead: "everyPage",
      head: [[{ content: "OTHER TEAM MEMBERS (" + record.others.length + ")", colSpan: 3, styles: { fillColor: C.navy } }],
        [{ content: "No.", styles: { halign: "center", fillColor: C.tint, textColor: C.navy, fontSize: 9 } }, { content: "Full name", styles: { fillColor: C.tint, textColor: C.navy, fontSize: 9 } }, { content: "Registration number", styles: { fillColor: C.tint, textColor: C.navy, fontSize: 9 } }]],
      body: memberRows, columnStyles: { 0: { cellWidth: numW }, 1: { cellWidth: nameW }, 2: { cellWidth: regW } }
    }));
    y = doc.lastAutoTable.finalY + 9;

    // --- proposed supervisor ---
    detailTable("PROPOSED SUPERVISOR", [
      ["Full name", shown(record.supervisor.name), true], ["Email address", shown(record.supervisor.email)], ["Phone number", shown(record.supervisor.phone)]
    ], C.green);
  }

  /* Header and footer are drawn last, on every page, so "Page X of Y" is right. */
  function drawFrame(doc, state, total) {
    const date = todayText();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      fillRect(doc, 0, 0, PAGE.w, 15, C.navy);
      fillRect(doc, 0, 15, PAGE.w, 1.3, C.green);
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor.apply(doc, C.white);
      doc.text(titleNow(), PAGE.left, 9.6);
      const info = state.pages[p];
      if (info) {
        doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(214, 232, 223);
        doc.text(info.label + (info.firstPage === p ? "" : "  (continued)"), PAGE.w - PAGE.right, 9.6, { align: "right" });
      }
      doc.setDrawColor.apply(doc, C.grid); doc.setLineWidth(0.3);
      doc.line(PAGE.left, PAGE.h - 15, PAGE.w - PAGE.right, PAGE.h - 15);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor.apply(doc, C.muted);
      doc.text(APP_NAME + "  ·  Printed " + date, PAGE.left, PAGE.h - 9.5);
      doc.setFont("helvetica", "bold"); doc.setTextColor.apply(doc, C.navy);
      doc.text("Page " + p + " of " + total, PAGE.w - PAGE.right, PAGE.h - 9.5, { align: "right" });
    }
  }

  function makePdf(records) {
    const JsPDF = jsPDFClass();
    const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    if (typeof doc.autoTable !== "function") throw new Error("The PDF table library is not loaded.");
    doc.setProperties({ title: titleNow(), subject: "Research groups, team members and proposed supervisors", author: APP_NAME, creator: APP_NAME, keywords: titleNow() === TITLE ? "research, class of 2027" : "research" });
    const state = { pages: {}, current: null };
    if (!records.length) {
      state.pages[1] = null;
      doc.setFont("helvetica", "normal"); doc.setFontSize(12); doc.setTextColor.apply(doc, C.muted);
      doc.text("No research groups to print.", PAGE.left, PAGE.top + 10);
    }
    records.forEach(function (rec, i) {
      if (i > 0) doc.addPage();
      const first = doc.getNumberOfPages();
      state.current = { label: rec.label, firstPage: first };
      state.pages[first] = state.current;
      drawPage(doc, rec, state);
    });
    // a page added by a long table belongs to the group that was being drawn (didDrawPage records it); fill any gap defensively
    const total = doc.getNumberOfPages();
    let last = null;
    for (let p = 1; p <= total; p++) { if (state.pages[p]) last = state.pages[p]; else if (last) state.pages[p] = last; }
    drawFrame(doc, state, total);
    return { doc: doc, pages: total };
  }

  /* ============================================================================================
   * 4. BROWSER: libraries on demand, download, and the Print dialog
   * ========================================================================================== */

  const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  const scriptBase = (function () {
    try { return document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/[^/]*(\?.*)?$/, "") + "vendor/" : "js/vendor/"; }
    catch (ignore) { return "js/vendor/"; }
  })();
  const loading = {};
  function loadScript(name) {
    if (loading[name]) return loading[name];
    loading[name] = new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = scriptBase + name; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { delete loading[name]; reject(new Error("Could not load " + name + ".")); };
      document.head.appendChild(s);
    });
    return loading[name];
  }
  async function ensureExcel() { if (!ROOT.ExcelJS) await loadScript("exceljs.min.js"); }
  async function ensurePdf() {
    if (!(ROOT.jspdf && ROOT.jspdf.jsPDF)) await loadScript("jspdf.umd.min.js");
    if (typeof ROOT.jspdf.jsPDF.API.autoTable !== "function") await loadScript("jspdf.plugin.autotable.min.js");
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.rel = "noopener"; a.hidden = true;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  async function exportXlsx(groups) {
    await ensureExcel();
    const records = buildRecords(groups);
    const buffer = await makeXlsx(records);
    download(new Blob([buffer], { type: XLSX_MIME }), fileBaseNow() + ".xlsx");
    return { groups: records.length, filename: fileBaseNow() + ".xlsx" };
  }

  async function exportPdf(groups) {
    await ensurePdf();
    const records = buildRecords(groups);
    const made = makePdf(records);
    download(made.doc.output("blob"), fileBaseNow() + ".pdf");
    return { groups: records.length, pages: made.pages, filename: fileBaseNow() + ".pdf" };
  }

  function initDialog() {
    const byId = id => document.getElementById(id);
    const open = byId("print-open");
    if (!open) return;
    const groupsNow = () => (window.Dashboard ? Dashboard.getGroups() : []);
    const buttons = { xlsx: byId("print-xlsx"), pdf: byId("print-pdf") };
    const status = byId("print-status");
    let busy = false;

    function say(text, isError) {
      status.textContent = text; status.hidden = !text;
      status.classList.toggle("notice-error", !!isError); status.classList.toggle("notice-ok", !isError);
    }
    function setBusy(kind) {
      busy = !!kind;
      Object.keys(buttons).forEach(k => { buttons[k].disabled = busy; buttons[k].setAttribute("aria-busy", String(kind === k)); buttons[k].classList.toggle("is-busy", kind === k); });
    }

    open.addEventListener("click", function () {
      const n = groupsNow().length;
      byId("print-count").textContent = n + (n === 1 ? " research group" : " research groups");
      say("");
      UI.openModal("print-modal");
    });

    async function run(kind) {
      if (busy) return;
      const groups = groupsNow();
      if (!groups.length) { say("There are no research groups to export yet.", true); return; }
      setBusy(kind); say(kind === "xlsx" ? "Preparing the Excel file…" : "Preparing the PDF…");
      try {
        const r = kind === "xlsx" ? await exportXlsx(groups) : await exportPdf(groups);
        say("Downloaded “" + r.filename + "” (" + r.groups + (r.groups === 1 ? " group" : " groups") + (r.pages ? ", " + r.pages + " pages" : "") + ").");
        if (window.UI) UI.toast("Download ready: " + r.filename);
      } catch (err) {
        console.error("export failed", err);
        say("The file could not be created. Please try again. If it keeps failing, tell the tracker owner.", true);
      } finally { setBusy(null); }
    }
    buttons.xlsx.addEventListener("click", () => run("xlsx"));
    buttons.pdf.addEventListener("click", () => run("pdf"));
  }

  const api = Object.freeze({ TITLE, buildRecords, makeXlsx, makePdf, buildWorkbook, exportXlsx, exportPdf, line, wrapLines });
  ROOT.Export = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      initDialog();
    });
  }
})();
