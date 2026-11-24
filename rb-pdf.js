/* Rock Bench real PDF downloads: certificates and batch reports as .pdf files.
   Shared by tool.html and dashboard.html. Requires jsPDF loaded first. */
(function () {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        console.error('RBPdf: jsPDF missing');
        return;
    }

    const INK = [18, 21, 17];
    const GREY = [92, 99, 88];
    const LINE = [220, 224, 209];
    const GREEN_BG = [232, 242, 214], GREEN_TX = [46, 82, 21], GREEN_BR = [201, 220, 172];
    const RED_BG = [249, 226, 224], RED_TX = [140, 29, 24], RED_BR = [229, 184, 180];
    const LIME = [185, 242, 39], LIME_TX = [20, 38, 0];
    const TAN_BG = [245, 233, 200], TAN_TX = [122, 90, 16];
    const FOREST = [69, 118, 34];

    const fmt = n => Number(n || 0).toLocaleString('en-US');
    const txt = s => (s === null || s === undefined) ? '' : String(s);

    function newDoc() {
        return new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    }

    /* ---------- certificate ---------- */

    const SITE_URL = 'https://rockbench.vercel.app'; // TODO: replace with real live URL

    function buildCertificate(run, user) {
        const doc = newDoc();
        const W = 210, H = 297;
        const M = 14;
        const x0 = M + 5 + 12, x1 = W - M - 5 - 12, w = x1 - x0;

        doc.setDrawColor(...INK); doc.setLineWidth(0.4);
        doc.rect(M, M, W - 2 * M, H - 2 * M);
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
        doc.rect(M + 5, M + 5, W - 2 * (M + 5), H - 2 * (M + 5));

        let y = M + 5 + 16;

        doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...INK);
        doc.text('ROCK', x0, y, { charSpace: 0.9 });
        const w1 = doc.getTextWidth('ROCK ') + 5 * 0.9;
        doc.setTextColor(...FOREST);
        doc.text('BENCH', x0 + w1, y, { charSpace: 0.9 });
        y += 11;

        doc.setFont('times', 'normal'); doc.setFontSize(22); doc.setTextColor(...INK);
        doc.text('Certificate of Verification', x0, y);
        y += 6.5;

        doc.setFont('courier', 'normal'); doc.setFontSize(8); doc.setTextColor(...GREY);
        const cid = `Certificate ID ${txt(run.id)} · Issued ${new Date(run.createdAtISO).toLocaleString('en-US')} (local time) · Benchmark Version 1.0`;
        const cidLines = doc.splitTextToSize(cid, w);
        cidLines.forEach((l, i) => doc.text(l, x0, y + i * 4));
        y += cidLines.length * 4 + 4;

        const isPass = run.verdict === 'pass';
        const rate = isPass ? '100%' : '0%';
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
        const vText = isPass
            ? 'PASS — 100% VERBATIM MATCH'
            : `FAIL — VERBATIM MISMATCH · ${fmt(run.totalDiffs)} diff(s) · first @${run.firstDiff}`;
        const vLines = doc.splitTextToSize(vText, w - 12);
        const vH = vLines.length * 7 + 9;
        doc.setFillColor(...(isPass ? GREEN_BG : RED_BG));
        doc.setDrawColor(...(isPass ? GREEN_BR : RED_BR)); doc.setLineWidth(0.3);
        doc.rect(x0, y, w, vH, 'FD');
        doc.setTextColor(...(isPass ? GREEN_TX : RED_TX));
        vLines.forEach((l, i) => doc.text(l, x0 + 6, y + 10 + i * 7));
        y += vH + 7;

        const disputed = !!run.disputed;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
        const sText = disputed ? 'DISPUTED — UNDER REVIEW' : 'VERIFIED';
        const sW = doc.getTextWidth(sText) + 8 + 0.4 * sText.length;
        doc.setFillColor(...(disputed ? TAN_BG : LIME));
        doc.rect(x0, y, sW, 7, 'F');
        doc.setTextColor(...(disputed ? TAN_TX : LIME_TX));
        doc.text(sText, x0 + 4, y + 4.7, { charSpace: 0.4 });
        y += 7;

        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY);
        const note = disputed
            ? `Dispute filed: ${txt(run.disputedAt)} — ${txt(run.disputeReason || 'No reason provided')}`
            : (isPass
                ? 'Expected and actual outputs are byte-for-byte identical.'
                : `${fmt(run.totalDiffs)} character difference(s) detected. First difference at 0-indexed position ${run.firstDiff}.`);
        const noteLines = doc.splitTextToSize(note, w);
        noteLines.forEach((l, i) => doc.text(l, x0, y + 4.5 + i * 4));
        y += 4.5 + noteLines.length * 4;

        function section(title) {
            y += 6.5;
            doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...GREY);
            doc.text(title, x0, y, { charSpace: 1 });
            doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
            doc.line(x0, y + 1.8, x1, y + 1.8);
            y += 5.5;
        }
        function row(label, value) {
            if (y > H - 45) { doc.addPage(); y = M + 5 + 16; }
            doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GREY);
            doc.text(label, x0, y);
            doc.setFont('courier', 'normal'); doc.setFontSize(8); doc.setTextColor(...INK);
            const lines = doc.splitTextToSize(txt(value), w - 42);
            lines.forEach((l, i) => doc.text(l, x0 + 42, y + i * 3.9));
            y += Math.max(4.6, lines.length * 3.9 + 0.6);
        }

        section('TEST IDENTIFICATION');
        row('Test name', run.prompt || '—');
        row('System tested', run.model);
        row('Evaluator', `${txt(user && user.name)}${user && user.email ? ` · ${txt(user.email)}` : ''}`);
        row('Test category', 'Verbatim recall · single-run memory test');
        row('Test protocol', 'Rock Bench Protocol v1.0 · SHA-256 byte-for-byte comparison');

        section('VERIFIED RESULTS');
        row('Test executions', '1');
        row('Successful executions', isPass ? '1' : '0');
        row('Failed executions', isPass ? '0' : '1');
        row('Exact-match rate', rate);
        row('Total data processed', `${fmt(run.expectedLen)} characters · ${fmt(run.expectedBytes != null ? run.expectedBytes : run.expectedLen)} bytes`);
        row('Verification method', 'Deterministic SHA-256 comparison · no AI judgment');

        section('VERIFICATION STATEMENT');
        doc.setFont('times', 'normal'); doc.setFontSize(9); doc.setTextColor(...INK);
        const stmt = 'The Rock Benchmark certifies that the above test was executed and evaluated against its documented verification protocol. The recorded results satisfied the specified verification criteria.';
        const stmtLines = doc.splitTextToSize(stmt, w);
        stmtLines.forEach((l, i) => doc.text(l, x0, y + i * 4.2));
        y += stmtLines.length * 4.2;

        section('TECHNICAL EVIDENCE');
        row('Original data · SHA-256', run.expectedHash);
        row('Test output · SHA-256', run.actualHash);
        row('Expected length', `${fmt(run.expectedLen)} characters${run.expectedBytes != null ? ` · ${fmt(run.expectedBytes)} bytes` : ''}`);
        row('Actual length', `${fmt(run.actualLen)} characters${run.actualBytes != null ? ` · ${fmt(run.actualBytes)} bytes` : ''}`);
        row('Differences', fmt(run.totalDiffs));
        row('First difference', (run.firstDiff === null || run.firstDiff === undefined) ? '— none —' : `0-indexed position ${run.firstDiff} (1-indexed ${run.firstDiff + 1})`);
        row('Execution logs', run.screenshots && run.screenshots.length ? run.screenshots.map(s => s.name).join(', ') : '— none —');
        row('Reproducibility evidence', run.youtube || '— none —');

        section('CERTIFICATION');
        if (y > H - 60) { doc.addPage(); y = M + 5 + 16; }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...(isPass ? GREEN_TX : RED_TX));
        doc.text(`Result: ${isPass ? 'PASS' : 'FAIL'}`, x0, y);
        y += 5.5;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...INK);
        doc.text('Issued by: The Rock Benchmark', x0, y);
        y += 4.5;
        doc.text(`Authorized Representative: ${txt(user && user.name)}${user && user.email ? ` (${txt(user.email)})` : ''}`, x0, y);
        y += 7;
        doc.setDrawColor(...GREY); doc.setLineWidth(0.3);
        doc.line(x0, y, x0 + 70, y);
        doc.line(x1 - 70, y, x1, y);
        doc.setFontSize(7); doc.setTextColor(...GREY);
        doc.text('Signature', x0, y + 4);
        doc.text('Date', x1 - 70, y + 4);
        y += 9;
        doc.setFontSize(8); doc.setTextColor(...INK);
        const valText = `Evidence & Certificate Validation: ${SITE_URL}`;
        doc.splitTextToSize(valText, w).forEach((l, i) => doc.text(l, x0, y + i * 4));
        y += 4;

        const fy = H - M - 12;
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
        doc.line(x0, fy, x1, fy);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...GREY);
        doc.text('The Rock Benchmark · Deterministic Testing · Verifiable Results · Reproducible Evidence', x0, fy + 4.5);

        return doc;
    }

    /* ---------- batch report ---------- */

    function buildBatchReport(batch, user, runs) {
        const doc = newDoc();
        const W = 210, H = 297, M = 16;
        const x0 = M, x1 = W - M, w = x1 - x0;
        let y = M + 10;

        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...FOREST);
        doc.text('ROCK BENCH · BATCH REPORT', x0, y, { charSpace: 0.8 });
        y += 9;

        doc.setFont('times', 'normal'); doc.setFontSize(17); doc.setTextColor(...INK);
        doc.text(`${batch.done} run${batch.done === 1 ? '' : 's'} · ${batch.pass} pass · ${batch.fail} fail`, x0, y);
        y += 7;

        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY);
        doc.text(`Started ${new Date(batch.startedAtISO).toLocaleString('en-US')} · Evaluator: ${txt(user ? (user.name || user.email || 'Unknown') : 'Unknown')}`, x0, y);
        y += 9;

        const passRate = batch.done > 0 ? `${Math.round((batch.pass / batch.done) * 100)}%` : '—';
        const totals = [
            ['RUNS', `${batch.done} / ${batch.target}`],
            ['PASS', fmt(batch.pass)],
            ['FAIL', fmt(batch.fail)],
            ['PASS RATE', passRate],
            ['CHARS VERIFIED', fmt(batch.totalChars)],
            ['BYTES VERIFIED', fmt(batch.totalBytes)],
        ];
        const gap = 2.5, bw = (w - gap * 5) / 6;
        totals.forEach((t, i) => {
            const bx = x0 + i * (bw + gap);
            doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
            doc.rect(bx, y, bw, 13);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(5); doc.setTextColor(...GREY);
            doc.text(t[0], bx + 2, y + 4.5, { charSpace: 0.1 });
            doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...INK);
            doc.text(t[1], bx + 2, y + 10);
        });
        y += 20;

        const cols = [8, 34, 40, 14, 28, 32, 22];
        const cx = [];
        let acc = x0;
        cols.forEach(c => { cx.push(acc); acc += c; });
        const rightCol = i => cx[i] + cols[i];

        function header() {
            const heads = ['#', 'TIME', 'MODEL', 'VERDICT', 'CHARS E/A', 'BYTES E/A', 'DIFFS'];
            doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(...INK);
            heads.forEach((h, i) => {
                if (i >= 4) doc.text(h, rightCol(i), y, { align: 'right' });
                else doc.text(h, cx[i], y);
            });
            doc.setDrawColor(...INK); doc.setLineWidth(0.5);
            doc.line(x0, y + 1.5, x1, y + 1.5);
            y += 6.5;
        }
        header();

        runs.forEach((r, i) => {
            doc.setFont('courier', 'normal'); doc.setFontSize(7.5);
            const modelLines = doc.splitTextToSize(txt(r.model || '—'), cols[2] - 2);
            const rowH = Math.max(6.5, modelLines.length * 3.8 + 2.5);
            if (y + rowH > H - 22) { doc.addPage(); y = M + 10; header(); }

            doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GREY);
            doc.text(String(i + 1), cx[0], y);
            doc.text(new Date(r.createdAtISO).toLocaleString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }), cx[1], y);

            doc.setFont('courier', 'normal'); doc.setTextColor(...INK);
            modelLines.forEach((l, li) => doc.text(l, cx[2], y + li * 3.8));

            const isPass = r.verdict === 'pass';
            doc.setFont('helvetica', 'bold'); doc.setTextColor(...(isPass ? FOREST : RED_TX));
            doc.text(isPass ? 'PASS' : 'FAIL', cx[3], y);

            doc.setFont('courier', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...INK);
            doc.text(`${fmt(r.expectedLen)} / ${fmt(r.actualLen)}`, rightCol(4), y, { align: 'right' });
            doc.text(`${r.expectedBytes != null ? fmt(r.expectedBytes) : '—'} / ${r.actualBytes != null ? fmt(r.actualBytes) : '—'}`, rightCol(5), y, { align: 'right' });
            doc.text(fmt(r.totalDiffs), rightCol(6), y, { align: 'right' });

            doc.setDrawColor(...LINE); doc.setLineWidth(0.2);
            doc.line(x0, y + 2.8, x1, y + 2.8);
            y += rowH;
        });

        y += 6;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GREY);
        doc.splitTextToSize('Verbatim match = PASS, anything else = FAIL. SHA-256 fingerprints for every run are on each run\'s certificate.', w)
            .forEach(l => { doc.text(l, x0, y); y += 4; });

        y += 6;
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
        doc.line(x0, y, x1, y);
        doc.setFontSize(7);
        doc.text('The Rock Benchmark · Deterministic Testing · Verifiable Results · Reproducible Evidence', x0, y + 4.5);

        return doc;
    }

    /* ---------- public ---------- */

    function certificate(run, user) {
        buildCertificate(run, user).save(`rockbench-certificate-${run.id}.pdf`);
    }
    function batchReport(batch, user, runs) {
        buildBatchReport(batch, user, runs).save(`rockbench-batch-report-${new Date(batch.startedAtISO).toISOString().slice(0, 10)}.pdf`);
    }

    window.RBPdf = { certificate, batchReport, _certDoc: buildCertificate, _reportDoc: buildBatchReport };
})();
