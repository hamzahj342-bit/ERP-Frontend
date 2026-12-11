import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FaArrowLeft, FaPlus, FaEdit } from "react-icons/fa";
import Swal from "sweetalert2";
import NavigationBar from "../Components/NavigationBar";
import Footer from "../Components/Footer";
import Pagination from "../Components/Pagination";
import api from "../../api";
import "../RMForm.css";

const formatMoney = (n) =>
  Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const OpeningPartyBalanceList = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const load = async (p = 1) => {
    setLoading(true);
    try {
      const res = await api.get("/opening-party-balances", {
        params: { page: p, limit: 20 },
      });
      setRows(res.data?.data || []);
      setPage(res.data?.page || 1);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load opening party balances");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(page);
  }, [page]);

  return (
    <>
      <NavigationBar />
      <div className="erp-entity-page rm-page">
        <div className="erp-page-card card">
          <div className="erp-page-header card-header header-flex">
            <div className="erp-page-header-left">
              <button
                className="back-btn erp-back-btn"
                type="button"
                onClick={() => navigate("/payment-transactions")}
              >
                <FaArrowLeft />
              </button>
              <div>
                <h2 className="erp-page-title" style={{ color: "#0f172a" }}>
                  Opening Party Balances
                </h2>
                <p className="erp-page-subtitle" style={{ margin: 0 }}>
                  Startup receivable / payable balances for customers and suppliers
                </p>
              </div>
            </div>
            <div className="erp-header-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="add-sale-btn"
                onClick={() => navigate("/opening-party-balance-form")}
              >
                <FaPlus /> ADD OPENING BALANCES
              </button>
            </div>
          </div>

          <div className="erp-table-scroll">
            {loading ? (
              <div style={{ textAlign: "center", padding: 50 }}>Loading vouchers...</div>
            ) : (
              <table className="product-table entity-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Voucher No</th>
                    <th>Status</th>
                    <th>Total Amount</th>
                    <th>Created By</th>
                    <th style={{ textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.invoice_no}>
                      <td>{r.transaction_date || "—"}</td>
                      <td style={{ fontWeight: 600, color: "#495057" }}>{r.invoice_no}</td>
                      <td>{r.status || "posted"}</td>
                      <td style={{ fontWeight: 600, color: "#0f172a" }}>
                        {formatMoney(r.total_amount)}
                      </td>
                      <td>{r.created_by || "—"}</td>
                      <td
                        style={{
                          textAlign: "center",
                          display: "flex",
                          justifyContent: "center",
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          className="edit-btn-action"
                          onClick={async () => {
                            const result = await Swal.fire({
                              title: `Edit voucher ${r.invoice_no}?`,
                              icon: "question",
                              showCancelButton: true,
                              confirmButtonText: "Yes, edit",
                              cancelButtonText: "Cancel",
                            });
                            if (result.isConfirmed) {
                              navigate(
                                `/opening-party-balance-form?editInvoice=${encodeURIComponent(
                                  r.invoice_no
                                )}`
                              );
                            }
                          }}
                        >
                          <FaEdit /> Edit
                        </button>
                        <button
                          type="button"
                          className="primary-btn"
                          style={{ width: 140 }}
                          onClick={() =>
                            navigate(
                              `/opening-party-balance-form?viewInvoice=${encodeURIComponent(
                                r.invoice_no
                              )}`
                            )
                          }
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 30, color: "#6c757d" }}>
                        No opening party balances found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          {!loading && rows.length > 0 && (
            <div style={{ marginTop: 25, displayContent: "center", display: "flex" }}>
              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={(newPage) => setPage(newPage)}
              />
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
};

export default OpeningPartyBalanceList;
