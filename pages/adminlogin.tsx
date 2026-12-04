"use client";

import { API_URL } from "@/config/api";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import Cookies from "js-cookie";
import {
  FiEye,
  FiEyeOff,
  FiUser,
  FiMail,
  FiLock,
  FiShield,
  FiArrowLeft,
  FiAlertCircle,
  FiCheckCircle,
} from "react-icons/fi";
import styles from "@/styles/adminlogin.module.css";

const ADMIN_PANEL_EXCLUDED_ROLES = ["user", "doctor", "clinic", "b2buser"];

// Where a signed-in admin's dashboard is, or null when there is no valid
// (unexpired) admin session in the cookies.
const readAdminSession = (): { name: string; destination: string } | null => {
  const token = Cookies.get("token");
  const role = (Cookies.get("role") || "").toLowerCase();
  if (!token || !role || ADMIN_PANEL_EXCLUDED_ROLES.includes(role)) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload?.exp && payload.exp * 1000 < Date.now()) return null;
  } catch {
    return null;
  }
  return {
    name: Cookies.get("adminName") || "Admin",
    destination: role === "superadmin" ? "/Dashboard" : "/adminDashboard",
  };
};

export default function AdminLogin() {
  const router = useRouter();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

const [forgotMode, setForgotMode] = useState(false);
const [forgotData, setForgotData] = useState({
    email: "",
    otp: "",
    password: "",
  });
const [forgotStep, setForgotStep] = useState<"email" | "reset">("email");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  // Already signed in (e.g. came back here with the browser Back button).
  const [session, setSession] = useState<{ name: string; destination: string } | null>(null);
  useEffect(() => {
    const sync = () => {
      setSession(readAdminSession());
      // A page restored from the back/forward cache keeps its old state —
      // e.g. a "Signing in..." button. Reset it.
      setLoading(false);
    };
    sync();
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) sync();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const handleSignOut = () => {
    ["token", "role", "adminName"].forEach((name) => Cookies.remove(name, { path: "/" }));
    setSession(null);
    setFormData({ email: "", password: "" });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,

      [e.target.name]: e.target.value,
    });
  };

  /* ================= LOGIN ================= */

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");

    setLoading(true);

    try {
      const res = await fetch(
        `${API_URL}/auth/admin/login`,

        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(formData),
        },
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Login failed");
      }

      if (!data.token) {
        throw new Error("Token missing");
      }

      Cookies.set(
        "token",

        data.token,

        {
          path: "/",
          sameSite: "lax",
          expires: 30,
        },
      );

      Cookies.set(
        "role",

        data.role.toLowerCase(),

        {
          path: "/",
          sameSite: "lax",
          expires: 30,
        },
      );

      Cookies.set(
        "adminName",

        data.admin?.name || formData.email.split("@")[0],

        {
          path: "/",
          sameSite: "lax",
          expires: 30,
        },
      );

      // A full page load (not a client-side route change): Next 13's
      // client router can reuse a cached middleware redirect from before
      // the cookie existed and bounce back to this page. assign() also
      // keeps this page in history, so Back from the dashboard lands here.
      window.location.assign(
        data.role.toLowerCase() === "superadmin" ? "/Dashboard" : "/adminDashboard"
      );
      return; // keep the button in its loading state while the page changes
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    }
    setLoading(false);
  };

  /* ================= FORGOT PASSWORD ================= */

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");

    setSuccess("");
    setLoading(true);

    try {
      const res = await fetch(
        `${API_URL}/admins/forgot-password/send-otp`,

        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({ email: forgotData.email }),
        },
      );

      const data = await res.json().catch(() => ({
        message: "Server response error",
      }));

      if (!res.ok) {
        setError(data.message);

        return;
      }

      setSuccess(data.message || "Verification OTP sent to your email");

      setForgotStep("reset");
    } catch (error: any) {
      setError(error.message || "Unable to send reset OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");

    setSuccess("");
    setLoading(true);

    try {
      const res = await fetch(
        `${API_URL}/admins/forgot-password/reset`,

        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify(forgotData),
        },
      );

      const data = await res.json().catch(() => ({
        message: "Server response error",
      }));

      if (!res.ok) {
        setError(data.message);

        return;
      }

      setSuccess("Password changed successfully. Please login.");

      setForgotData({
        email: "",

        otp: "",

        password: "",
      });

      setTimeout(() => {
        setForgotMode(false);
        setForgotStep("email");
      }, 1000);
    } catch (error: any) {
      setError(error.message || "Password reset failed");
    } finally {
      setLoading(false);
    }
  };

  const openForgotPassword = () => {
    setError("");
    setSuccess("");
    setForgotMode(true);
    setForgotStep("email");
    setForgotData({
      email: formData.email,
      otp: "",
      password: "",
    });
  };

  const backToLogin = () => {
    setError("");
    setSuccess("");
    setForgotMode(false);
    setForgotStep("email");
  };

  return (
    <div className={styles.page}>
      <div className={styles.logoTop}>
        <Link href="/home">
          <Image
            src="/logo.jpeg"
            alt="logo"
            width={170}
            height={52}
            unoptimized
          />
        </Link>
      </div>

      <div className={styles.splitCard}>
        <div className={styles.imagePane}>
          <div className={styles.imageWrap}>
            <Image
              src="/login.jpg"
              alt="login"
              fill
              className={styles.heroImage}
              unoptimized
            />
          </div>
        </div>

        <div className={styles.formPane}>
          <div className={styles.formCard}>
            {forgotMode && (
              <div className={styles.iconBadge}>
                <FiShield />
              </div>
            )}

            {session && !forgotMode ? (
              <>
                <div className={styles.iconBadge}>
                  <FiCheckCircle />
                </div>
                <h2 className={styles.title}>You&apos;re signed in</h2>
                <p className={styles.subtitle}>
                  Signed in as <strong>{session.name}</strong>. Continue to your dashboard, or sign out
                  to log in with a different account.
                </p>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => window.location.assign(session.destination)}
                >
                  Go to dashboard
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  style={{
                    marginTop: 12,
                    width: "100%",
                    padding: "12px 16px",
                    borderRadius: 12,
                    border: "1.5px solid #d6e2ee",
                    background: "#ffffff",
                    color: "#334155",
                    fontWeight: 700,
                    fontSize: 15,
                    cursor: "pointer",
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
            <>
            <h2 className={styles.title}>
              {forgotMode ? "Forgot Password" : "Login as Admin"}
            </h2>

            {forgotMode && (
              <p className={styles.subtitle}>
                {forgotStep === "email"
                  ? "Enter your admin email and we'll send you a one-time verification code."
                  : "Enter the OTP sent to your email along with your new password."}
              </p>
            )}

            {forgotMode ? (
              <form
                className={styles.form}
                onSubmit={
                  forgotStep === "email" ? handleSendResetOtp : handleResetPassword
                }
              >
                <div className={styles.inputWrapper}>
                  <input
                    className={styles.input}
                    type="email"
                    placeholder="Enter Email"
                    value={forgotData.email}
                    onChange={(e) =>
                      setForgotData({
                        ...forgotData,

                        email: e.target.value,
                      })
                    }
                    required
                    disabled={forgotStep === "reset"}
                  />
                  <span className={styles.inputIcon}>
                    <FiMail />
                  </span>
                </div>

                {forgotStep === "reset" && (
                  <>
                    <div className={styles.inputWrapper}>
                      <input
                        className={`${styles.input} ${styles.otpInput}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="• • • • • •"
                        value={forgotData.otp}
                        onChange={(e) =>
                          setForgotData({
                            ...forgotData,

                            otp: e.target.value.replace(/\D/g, ""),
                          })
                        }
                        required
                      />
                      <span className={styles.inputIcon}>
                        <FiShield />
                      </span>
                    </div>

                    <div className={styles.inputWrapper}>
                      <input
                        className={styles.input}
                        type="password"
                        placeholder="New Password"
                        value={forgotData.password}
                        onChange={(e) =>
                          setForgotData({
                            ...forgotData,

                            password: e.target.value,
                          })
                        }
                        required
                      />
                      <span className={styles.inputIcon}>
                        <FiLock />
                      </span>
                    </div>
                  </>
                )}

                <button className={styles.button} disabled={loading}>
                  {loading
                    ? "Please wait..."
                    : forgotStep === "email"
                      ? "Send OTP"
                      : "Update Password"}
                </button>

                <div className={styles.linkRow}>
                  <p className={styles.homeLink} onClick={backToLogin}>
                    <FiArrowLeft /> Back to Login
                  </p>
                </div>
              </form>
            ) : (
              <form className={styles.form} onSubmit={handleSubmit}>
                <div className={styles.inputWrapper}>
                  <input
                    type="email"
                    name="email"
                    placeholder="Enter Email"
                    value={formData.email}
                    onChange={handleChange}
                    className={styles.input}
                    required
                  />

                  <span className={styles.inputIcon}>
                    <FiUser />
                  </span>
                </div>

                <div className={styles.inputWrapper}>
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    placeholder="Enter Password"
                    value={formData.password}
                    onChange={handleChange}
                    className={styles.input}
                    required
                  />

                  <span
                    className={styles.inputIcon}
                    role="button"
                    tabIndex={0}
                    onClick={() => setShowPassword(!showPassword)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        setShowPassword(!showPassword);
                      }
                    }}
                  >
                    {showPassword ? <FiEyeOff /> : <FiEye />}
                  </span>
                </div>

                <button className={styles.button} disabled={loading}>
                  {loading ? "Logging..." : "LOGIN"}
                </button>

                <div className={styles.linkRow}>
                  <p className={styles.homeLink} onClick={openForgotPassword}>
                    <FiLock /> Forgot Password?
                  </p>
                </div>
              </form>
            )}

            {error && (
              <p className={styles.error}>
                <FiAlertCircle className={styles.alertIcon} />
                <span>{error}</span>
              </p>
            )}

            {success && (
              <p className={styles.success}>
                <FiCheckCircle className={styles.alertIcon} />
                <span>{success}</span>
              </p>
            )}
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
