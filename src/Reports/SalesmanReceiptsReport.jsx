import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import * as XLSX from "xlsx-js-style";
import { FaArrowLeft, FaFileExcel, FaFilePdf, FaImage, FaMoneyBillWave } from "react-icons/fa";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import html2canvas from "html2canvas";
import Select from "react-select";
import NavigationBar from "../Components/NavigationBar";
import Footer from "../Components/Footer";
import api from "../../api";
import "./EntitiesLedgerReport/EntityLedgerReport.css";
import { localToday, localYearStart } from "../utils/localDate";

const formatMoney = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const SalesmanReceiptsReport = () => {
  const navigate = useNavigate();
  const reportRef = useRef(null);

  const [salesmen, setSalesmen] = useState([]);
  const [selectedSalesman, setSelectedSalesman] = useState(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!fromDate || !toDate) {
      setFromDate(localYearStart());
      setToDate(localToday());
    }
  }, []);

  useEffect(() => {
    const loadSalesmen = async () => {
      try {
        const res = await api.get("/salesmen", { params: { active_only: true } });
        const list = Array.isArray(res.data) ? res.data : res.data?.salesmen || [];
        setSalesmen(
          list.map((s) => ({
            value: s.id,
            label: s.name || `Salesman #${s.id}`,
          }))
        );
      } catch {
        toast.error("Failed to load salesmen");
        setSalesmen([]);
      }
    };
    loadSalesmen();
  }, []);

  useEffect(() => {
    if (selectedSalesman && fromDate && toDate) {
      const t = setTimeout(() => fetchReport(), 300);
      return () => clearTimeout(t);
    }
  }, [selectedSalesman, fromDate, toDate]);

  const fetchReport = async () => {
    if (!selectedSalesman || !fromDate || !toDate) {
      toast.error("Please select salesman and dates");
      return;
    }
    setLoading(true);
    try {
      const res = await api.get("/reports/salesman-receipts", {
        params: {
          salesman_id: selectedSalesman.value,
          fromDate,
          toDate,
        },
      });
      setReport(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load salesman receipts");
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    if (!report) return;
    const headerStyle = {
      fill: { fgColor: { rgb: "1E293B" } },
      font: { color: { rgb: "FFFFFF" }, bold: true },
    };
    const numStyle = { alignment: { horizontal: "right" }, numFmt: "#,##0.00" };
    const name = report.salesman?.name || "Salesman";
    const rows = [
      [{ v: `Salesman Receipts: ${name}`, s: { font: { bold: true, sz: 14 } } }],
      [{ v: `Period: ${fromDate} to ${toDate}` }],
      [],
      [
        { v: "DATE", s: headerStyle },
        { v: "VOUCHER #", s: headerStyle },
        { v: "PARTY / ACCOUNT", s: headerStyle },
        { v: "ENTITY", s: headerStyle },
        { v: "PARTICULARS", s: headerStyle },
        { v: "AMOUNT", s: headerStyle },
      ],
    ];

    (report.transactions || []).forEach((t) => {
      rows.push([
        { v: t.transaction_date || "" },
        { v: t.invoice_no || "" },
        { v: t.account_name || "" },
        { v: t.entity_name || "" },
        { v: t.description || "" },
        { v: Number(t.amount || 0), s: numStyle },
      ]);
    });

    rows.push([
      { v: "Total Received", s: { font: { bold: true } } },
      "",
      "",
      "",
      "",
      { v: Number(report.totals?.received || 0), s: { ...numStyle, font: { bold: true } } },
    ]);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [
      { wch: 12 },
      { wch: 16 },
      { wch: 24 },
      { wch: 22 },
      { wch: 36 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SalesmanReceipts");
    XLSX.writeFile(wb, `${name}_Salesman_Receipts.xlsx`);
  };

  const exportToPDF = () => {
    if (!report) return toast.warning("No report to export.");
    const doc = new jsPDF("l", "mm", "a4");
    const name = report.salesman?.name || "Salesman";
    const marginX = 12;
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 22, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("Salesman Receipts", marginX, 10);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(name, marginX, 17);
    doc.text(`Period: ${fromDate}  to  ${toDate}`, pageW - marginX, 17, { align: "right" });

    const body = [
      ...(report.transactions || []).map((t) => [
        t.transaction_date || "",
        t.invoice_no || "-",
        t.account_name || "-",
        t.entity_name || "-",
        t.description || "-",
        formatMoney(t.amount),
      ]),
      [
        {
          content: "Total Received",
          colSpan: 5,
          styles: { fontStyle: "bold", fillColor: [220, 252, 231] },
        },
        {
          content: formatMoney(report.totals?.received),
          styles: { fontStyle: "bold", halign: "right", fillColor: [220, 252, 231] },
        },
      ],
    ];

    autoTable(doc, {
      startY: 28,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [["Date", "Voucher #", "Party / Account", "Entity", "Particulars", "Amount"]],
      body,
      styles: { fontSize: 8, cellPadding: 2.5, overflow: "linebreak", valign: "middle" },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold", fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 34 },
        2: { cellWidth: 42 },
        3: { cellWidth: 42 },
        4: { cellWidth: 70 },
        5: { cellWidth: 32, halign: "right" },
      },
      theme: "grid",
    });

    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Page ${i} of ${pageCount}`, pageW - marginX, doc.internal.pageSize.getHeight() - 8, {
        align: "right",
      });
    }

    doc.save(`${name}_Salesman_Receipts.pdf`);
    toast.success(pageCount > 1 ? `PDF saved (${pageCount} pages).` : "PDF saved.");
  };

  const exportToPNG = async () => {
    if (!report || !reportRef.current) return toast.warning("No report to export.");
    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
      });
      const link = document.createElement("a");
      link.download = `${report.salesman?.name || "Salesman"}_Salesman_Receipts.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      toast.success("Image downloaded.");
    } catch (err) {
      console.error(err);
      toast.error("Image export failed.");
    }
  };

  const selectStyles = {
    control: (p) => ({
      ...p,
      minWidth: "240px",
      minHeight: "32px",
      height: "32px",
      borderRadius: "6px",
      borderColor: "#e2e8f0",
      fontSize: "12px",
      boxShadow: "none",
    }),
    valueContainer: (p) => ({ ...p, padding: "0 8px", height: "30px" }),
    indicatorsContainer: (p) => ({ ...p, height: "30px" }),
    input: (p) => ({ ...p, margin: 0, padding: 0 }),
    singleValue: (p) => ({ ...p, fontSize: "12px", color: "#334155" }),
    placeholder: (p) => ({ ...p, fontSize: "12px", color: "#94a3b8" }),
    menu: (p) => ({ ...p, zIndex: 9999, fontSize: "12px" }),
    option: (p) => ({ ...p, fontSize: "12px", padding: "6px 10px" }),
  };

  return (
    <>
      <NavigationBar />
      <div className="elr-page">
        <div className="elr-card">
          <div className="elr-header">
            <div className="elr-header-top">
              <div className="elr-header-left">
                <button
                  type="button"
                  className="back-btn erp-back-btn"
                  onClick={() => navigate("/reports")}
                >
                  <FaArrowLeft />
                </button>
                <div>
                  <h2 className="elr-title">
                    <FaMoneyBillWave /> Salesman Receipts
                  </h2>
                  <p className="elr-subtitle">
                    Customer payments received on Receivable, tagged to a salesman (JV, BRV, CRV).
                  </p>
                </div>
              </div>

              {report && (
                <div className="elr-export-group">
                  <button type="button" className="icon-button bg-pdf" onClick={exportToPDF} title="PDF">
                    <FaFilePdf />
                  </button>
                  <button type="button" className="icon-button bg-excel" onClick={exportToExcel} title="Excel">
                    <FaFileExcel />
                  </button>
                  <button type="button" className="icon-button bg-png" onClick={exportToPNG} title="Image">
                    <FaImage />
                  </button>
                </div>
              )}
            </div>

            <div className="elr-filters">
              <Select
                options={salesmen}
                value={selectedSalesman}
                onChange={setSelectedSalesman}
                placeholder="Select salesman..."
                isClearable
                isSearchable
                styles={selectStyles}
              />
              <input
                type="date"
                className="date-input"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <input
                type="date"
                className="date-input"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
              <button type="button" className="elr-get-btn" onClick={fetchReport}>
                {loading ? "..." : "Get Report"}
              </button>
            </div>
          </div>

          {report && (
            <div ref={reportRef} className="elr-result">
              <h3 className="elr-result-title">
                Salesman Receipts: {report.salesman?.name || selectedSalesman?.label}
              </h3>

              <div className="elr-meta">
                <span>
                  <strong>Period:</strong> {fromDate} to {toDate}
                </span>
                <span>
                  <strong>Entries:</strong>{" "}
                  <span className="elr-meta-value">{report.totals?.count || 0}</span>
                </span>
                <span>
                  <strong>Total Received:</strong>{" "}
                  <span className="elr-meta-value">PKR {formatMoney(report.totals?.received)}</span>
                </span>
              </div>

              <div className="elr-table-scroll">
                <table className="elr-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Voucher #</th>
                      <th>Party / Account</th>
                      <th>Entity</th>
                      <th>Particulars</th>
                      <th className="text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(report.transactions || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center" style={{ padding: 20, color: "#64748b" }}>
                          No Receivable receipts tagged to this salesman in the period.
                        </td>
                      </tr>
                    ) : (
                      (report.transactions || []).map((t) => (
                        <tr key={t.id} className="elr-txn-row">
                          <td>{t.transaction_date || "—"}</td>
                          <td>
                            {t.invoice_no ? (
                              <Link
                                to={`/payment-transaction/${encodeURIComponent(t.invoice_no)}`}
                                style={{ color: "#0284c7", fontWeight: 600, textDecoration: "none" }}
                              >
                                {t.invoice_no}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>{t.account_name || "—"}</td>
                          <td>{t.entity_name || "—"}</td>
                          <td>{t.description || "—"}</td>
                          <td className="text-right font-bold">{formatMoney(t.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="elr-closing">
                <strong>Total Received: </strong>
                <span className="elr-closing-value">PKR {formatMoney(report.totals?.received)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
};

export default SalesmanReceiptsReport;
