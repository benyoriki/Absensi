/* ==========================================================================
   DIGITAL PRG ATTENDANCE — LOGIN PAGE LOGIC
   ========================================================================== */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    if (!assertDependenciesLoaded(["Store", "CONFIG", "Modal"])) return;

    // Jika sudah login, langsung arahkan ke dashboard masing-masing.
    const existing = Store.currentUser();
    if (existing) {
      window.location.replace(existing.role === "admin" ? "admin.html" : "employee.html");
      return;
    }

    const viewLogin = document.getElementById("view-login");
    const viewAdminLogin = document.getElementById("view-admin-login");

    /* ---------------- Login karyawan ---------------- */
    const loginForm = document.getElementById("login-form");
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      clearErrors(["login-username-error", "login-password-error"]);
      const username = document.getElementById("login-username").value.trim();
      const password = document.getElementById("login-secret").value;

      setStatus("login-status", "", "");
      if (!username) return setError("login-username-error", "ID Karyawan wajib diisi.");
      if (!password) return setError("login-password-error", "Kata sandi wajib diisi.");

      setLoading(true);
      setStatus("login-status", "loading", "Memverifikasi akun…");
      setTimeout(() => {
        const result = Store.login(username, password, "employee");
        setLoading(false);
        if (!result.ok) {
          setError("login-password-error", result.error);
          setStatus("login-status", "error", result.error);
          showToast(result.error, "error");
          return;
        }
        setStatus("login-status", "success", "Berhasil masuk. Mengalihkan ke dashboard…");
        showToast("Berhasil masuk. Mengalihkan…", "success");
        setTimeout(() => window.location.href = "employee.html", 400);
      }, 450);
    });

    function setLoading(isLoading) {
      const btn = document.getElementById("login-submit-btn");
      const label = document.getElementById("login-submit-label");
      btn.disabled = isLoading;
      label.innerHTML = isLoading ? '<span class="spinner spinner--on-dark"></span> Memproses…' : "Masuk";
    }

    /* ---------------- Tombol akun demo ---------------- */
    const demoEmp = document.getElementById("demo-employee-btn");
    if (demoEmp) demoEmp.addEventListener("click", () => {
      document.getElementById("login-username").value = "LKN001";
      document.getElementById("login-secret").value = "123456";
      document.getElementById("login-submit-btn").click();
    });
    const demoAdm = document.getElementById("demo-admin-btn");
    if (demoAdm) demoAdm.addEventListener("click", () => {
      document.getElementById("admin-username").value = "admin";
      document.getElementById("admin-secret").value = "admin123";
      document.getElementById("admin-login-form").querySelector('button[type="submit"]').click();
    });

    /* ---------------- Akses admin (tautan jelas, bukan tap tersembunyi) --- */
    // Bug fix: sebelumnya akses admin hanya bisa dibuka dengan mengetuk
    // logo 5 kali dalam 2 detik — cara ini membingungkan dan tidak jelas
    // bagi pengguna. Sekarang tersedia tautan "Masuk sebagai Admin" yang
    // terlihat jelas di halaman login karyawan.
    const adminAccessLink = document.getElementById("admin-access-link");
    if (adminAccessLink) {
      adminAccessLink.addEventListener("click", () => {
        viewLogin.hidden = true;
        viewAdminLogin.hidden = false;
        document.getElementById("admin-username").focus();
      });
    }

    document.getElementById("back-to-login-btn").addEventListener("click", () => {
      viewAdminLogin.hidden = true;
      viewLogin.hidden = false;
    });

    /* ---------------- Login admin ---------------- */
    const adminForm = document.getElementById("admin-login-form");
    let adminSubmitting = false;
    adminForm.addEventListener("submit", (e) => {
      e.preventDefault();
      // Bug fix (anti klik-ganda): tanpa penjaga ini, menekan tombol
      // submit berkali-kali dengan cepat bisa memicu beberapa proses
      // redirect sekaligus.
      if (adminSubmitting) return;
      clearErrors(["admin-username-error", "admin-pin-error"]);
      setStatus("admin-login-status", "", "");
      const username = document.getElementById("admin-username").value.trim();
      const pin = document.getElementById("admin-secret").value;
      if (!username) return setError("admin-username-error", "Username admin wajib diisi.");
      if (!pin) return setError("admin-pin-error", "Password/PIN wajib diisi.");

      const result = Store.login(username, pin, "admin");
      if (!result.ok) {
        setError("admin-pin-error", result.error);
        setStatus("admin-login-status", "error", result.error);
        showToast(result.error, "error");
        return;
      }
      adminSubmitting = true;
      setStatus("admin-login-status", "success", "Verifikasi admin berhasil. Mengalihkan…");
      showToast("Verifikasi admin berhasil.", "success");
      setTimeout(() => window.location.href = "admin.html", 350);
    });
  });

  // Banner status form: kind = "loading" | "error" | "success" | "" (sembunyikan).
  function setStatus(id, kind, msg) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!kind) { el.hidden = true; el.textContent = ""; el.removeAttribute("data-kind"); return; }
    el.hidden = false;
    el.setAttribute("data-kind", kind);
    el.textContent = msg;
  }
  function setError(id, msg) { const el = document.getElementById(id); if (el) el.textContent = msg; }
  function clearErrors(ids) { ids.forEach((id) => setError(id, "")); }
})();
