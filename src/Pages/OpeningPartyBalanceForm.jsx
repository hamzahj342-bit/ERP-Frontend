import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Select from "react-select";
import { toast } from "react-toastify";
import { FaArrowLeft, FaPlus, FaTrash } from "react-icons/fa";
import NavigationBar from "../Components/NavigationBar";
import Footer from "../Components/Footer";
import api from "../../api";
import { localToday } from "../utils/localDate";
import "../Transactions.css";
import "../RMForm.css";

const formatMoney = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const emptyLine = () => ({
  entity_id: "",
  side: "receivable",
  amount: "",
  remarks: "",
});

const selectStyles = {
  control: (p) => ({
    ...p,
    minHeight: 35,
    height: 32,
    borderRadius: 6,
    borderColor: "#e2e8f0",
    fontSize: 12,
    boxShadow: "none",
  }),
  valueContainer: (p) => ({ ...p, padding: "0 8px", height: 30 }),
  input: (p) => ({ ...p, margin: 0, padding: 0 }),
  indicatorsContainer: (p) => ({ ...p, height: 30 }),
  clearIndicator: (p) => ({ ...p, padding: 4 }),
  dropdownIndicator: (p) => ({ ...p, padding: 4 }),
  singleValue: (p) => ({ ...p, fontSize: 12, margin: 0 }),
  placeholder: (p) => ({ ...p, fontSize: 12, margin: 0 }),
  menu: (p) => ({ ...p, zIndex: 9999, fontSize: 12 }),
  menuPortal: (p) => ({ ...p, zIndex: 9999 }),
  option: (p) => ({ ...p, fontSize: 12, padding: "6px 10px" }),
};

const toOptions = (raw) => {
  const list = Array.isArray(raw) ? raw : raw?.entities || raw?.data || [];
  return list
    .filter((e) => e?.id && String(e.name || "").toLowerCase() !== "opening startup")
    .map((e) => ({ value: Number(e.id), label: e.name || `Party #${e.id}` }));
};

const OpeningPartyBalanceForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const viewInvoice = params.get("viewInvoice");
  const editInvoice = params.get("editInvoice");
  const loadInvoice = editInvoice || viewInvoice;
  const isEditMode = !!editInvoice;
  const isView = !!viewInvoice && !isEditMode;
  const canEdit = isEditMode || !isView;

  const [transactionDate, setTransactionDate] = useState(localToday());
  const [remarks, setRemarks] = useState("");
  const [lines, setLines] = useState([emptyLine()]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [invoiceNo, setInvoiceNo] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!!loadInvoice);

  const fetchInvoiceNo = useCallback(async () => {
    try {
      const res = await api.get("/payment-transactions/invoice-no", {
        params: { prefix: "OPB" },
      });
      setInvoiceNo(res.data?.invoice_no || "OPB-0001");
    } catch {
      setInvoiceNo("OPB-????");
      toast.error("OPB voucher type missing — run seed_opb_voucher_type migration");
    }
  }, []);

  useEffect(() => {
    const loadParties = async () => {
      try {
        const [custRes, suppRes] = await Promise.all([
          api.get("/entities/customer"),
          api.get("/entities/suppliers"),
        ]);
        setCustomers(toOptions(custRes.data));
        setSuppliers(toOptions(suppRes.data));
      } catch {
        toast.error("Failed to load customers / suppliers");
        setCustomers([]);
        setSuppliers([]);
      }
    };
    loadParties();
    if (!loadInvoice) fetchInvoiceNo();
  }, [fetchInvoiceNo, loadInvoice]);

  useEffect(() => {
    if (!loadInvoice) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get(
          `/opening-party-balances/${encodeURIComponent(loadInvoice)}`
        );
        const m = res.data;
        setInvoiceNo(m.invoice_no || "");
        setTransactionDate(String(m.transaction_date || "").slice(0, 10));
        setRemarks(m.remarks || "");
        const details = m.details || [];
        setLines(
          details.length
            ? details.map((d) => ({
                entity_id: d.entity_id,
                side: d.side,
                amount: String(d.amount ?? ""),
                remarks: d.remarks || "",
                entity_name: d.entity?.name || "",
              }))
            : [emptyLine()]
        );
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to load voucher");
        navigate("/opening-party-balance-entry");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [loadInvoice, navigate]);

  const total = useMemo(
    () => lines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0),
    [lines]
  );

  const updateLine = (index, patch) => {
    setLines((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addLine = () => setLines((prev) => [...prev, emptyLine()]);

  const removeLine = (index) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  };

  const partyOptionsForSide = (side) => (side === "payable" ? suppliers : customers);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!transactionDate) return toast.error("Date is required");

    const payloadLines = [];
    for (let i = 0; i < lines.length; i++) {
      const row = lines[i];
      const amount = parseFloat(row.amount);
      if (!row.entity_id) return toast.error(`Select party on line ${i + 1}`);
      if (!(amount > 0)) return toast.error(`Enter amount on line ${i + 1}`);
      if (row.side !== "receivable" && row.side !== "payable") {
        return toast.error(`Invalid side on line ${i + 1}`);
      }
      payloadLines.push({
        entity_id: Number(row.entity_id),
        side: row.side,
        amount,
        remarks: row.remarks || null,
      });
    }

    const payload = {
      transaction_date: transactionDate,
      remarks: remarks || null,
      lines: payloadLines,
    };

    setSaving(true);
    try {
      if (isEditMode) {
        const res = await api.put(
          `/opening-party-balances/${encodeURIComponent(editInvoice)}`,
          payload
        );
        toast.success(`Updated ${res.data.invoice_no}`);
      } else {
        const res = await api.post("/opening-party-balances", payload);
        toast.success(`Saved ${res.data.invoice_no}`);
      }
      navigate("/opening-party-balance-entry");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save opening balances");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <>
        <NavigationBar />
        <div className="rm-page-wrapper voucher-form-page">
          <div className="rm-content-container" style={{ padding: 40 }}>
            Loading...
          </div>
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      <NavigationBar />
      <div className="rm-page-wrapper voucher-form-page">
        <div className="rm-content-container">
          <div className="rm-header-section">
            <button
              className="back-btn erp-back-btn"
              type="button"
              onClick={() => navigate("/opening-party-balance-entry")}
            >
              <FaArrowLeft />
            </button>
            <h2 className="form-title erp-page-title">
              {isEditMode
                ? `Edit Opening Party Balance (${invoiceNo})`
                : isView
                  ? `Opening Party Balance (${invoiceNo})`
                  : "Opening Party Balance Entry"}
            </h2>
          </div>

          <div className="rm-main-card">
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "#64748b" }}>
              Receivable = customer owes you · Payable = you owe supplier. Opposite posts to
              Opening Balance Equity.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="info-grid">
                <div className="info-item">
                  <label>Voucher No</label>
                  <input
                    type="text"
                    value={invoiceNo}
                    readOnly
                    className="rm-input-field readonly-input"
                  />
                </div>
                <div className="info-item">
                  <label>Transaction Date</label>
                  <input
                    type="date"
                    className="rm-input-field"
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    disabled={!canEdit}
                    required
                  />
                </div>
                <div className="info-item">
                  <label>Remarks</label>
                  <input
                    className="rm-input-field"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    disabled={!canEdit}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="voucher-table-wrapper">
                <table className="erp-voucher-table">
                  <thead>
                    <tr>
                      <th style={{ width: "180px" }}>Side</th>
                      <th>Party</th>
                      <th style={{ width: "160px" }}>Amount</th>
                      <th>Line remarks</th>
                      {canEdit && (
                        <th style={{ width: "80px", textAlign: "center" }}>Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((row, index) => {
                      const opts = partyOptionsForSide(row.side);
                      const selected =
                        opts.find((o) => o.value === Number(row.entity_id)) ||
                        (row.entity_name
                          ? { value: row.entity_id, label: row.entity_name }
                          : null);
                      return (
                        <tr key={index}>
                          <td>
                            <select
                              className="rm-input-field"
                              value={row.side}
                              disabled={!canEdit}
                              onChange={(e) =>
                                updateLine(index, {
                                  side: e.target.value,
                                  entity_id: "",
                                })
                              }
                            >
                              <option value="receivable">Receivable (Customer)</option>
                              <option value="payable">Payable (Supplier)</option>
                            </select>
                          </td>
                          <td>
                            {!canEdit ? (
                              selected?.label || row.entity_name || "—"
                            ) : (
                              <Select
                                options={opts}
                                value={selected}
                                onChange={(opt) =>
                                  updateLine(index, { entity_id: opt?.value || "" })
                                }
                                placeholder={
                                  row.side === "payable"
                                    ? "Select supplier..."
                                    : "Select customer..."
                                }
                                isClearable
                                isSearchable
                                menuPortalTarget={
                                  typeof document !== "undefined" ? document.body : null
                                }
                                menuPosition="fixed"
                                styles={selectStyles}
                              />
                            )}
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="rm-input-field"
                              style={{ textAlign: "right" }}
                              value={row.amount}
                              disabled={!canEdit}
                              onChange={(e) => updateLine(index, { amount: e.target.value })}
                              required={canEdit}
                            />
                          </td>
                          <td>
                            <input
                              className="rm-input-field"
                              value={row.remarks}
                              disabled={!canEdit}
                              onChange={(e) => updateLine(index, { remarks: e.target.value })}
                              placeholder="Optional"
                            />
                          </td>
                          {canEdit && (
                            <td>
                              <div className="voucher-actions-row">
                                <button
                                  type="button"
                                  onClick={addLine}
                                  className="voucher-icon-btn"
                                  title="Add row"
                                >
                                  <FaPlus />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeLine(index)}
                                  className="voucher-icon-btn is-danger"
                                  title="Remove row"
                                >
                                  <FaTrash />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="voucher-summary-total">
                Total: <span>Rs. {formatMoney(total)}</span>
              </div>
              {canEdit && (
                <button type="submit" className="save-btn" disabled={saving}>
                  {saving ? "Saving..." : isEditMode ? "Update Voucher" : "Save Voucher"}
                </button>
              )}
            </form>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default OpeningPartyBalanceForm;
