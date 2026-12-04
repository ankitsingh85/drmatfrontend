"use client";
import { useState } from "react";
import { useRouter } from "next/router";
import Cookies from "js-cookie";
import Image from "next/image";
import Topbar from "@/components/Layout/Topbar";
import styles from "@/styles/components/forms/MobileLogin.module.css";
import illustration from "../public/login.jpg";
import registerIllustration from "../public/register.jpg";
import otpIllustration from "../public/otp.jpg";
import { API_URL } from "@/config/api";
import { resolveMediaUrl } from "@/lib/media";
import { useToast } from "@/context/ToastContext";

export default function Login() {
  const router = useRouter();
  const toast = useToast();
  const nextPath = (router.query?.next as string) || "/home";

  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSessionId, setOtpSessionId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"mobile" | "otp" | "profile">("mobile");
  const [loading, setLoading] = useState(false);

  const completeLogin = (data: any, fallbackMobile: string) => {
    const cookieOptions = {
      path: "/",
      sameSite: "lax" as const,
      secure: typeof window !== "undefined" && window.location.protocol === "https:",
      expires: 30, // stay signed in for 30 days (until the token expires)
    };

    Cookies.remove("clinicId");
    Cookies.remove("clinicName");

    Cookies.set("token", data.token, cookieOptions);
    Cookies.set("email", data.user.email || "", cookieOptions);
    Cookies.set("username", data.user.name || "", cookieOptions);
    Cookies.set("contactNo", data.user.contactNo || fallbackMobile, cookieOptions);
    Cookies.set("role", "user", cookieOptions);
    const normalizedProfileImage = resolveMediaUrl(data.user?.profileImage);
    if (normalizedProfileImage && !/^data:image\//i.test(normalizedProfileImage)) {
      Cookies.set("profileImage", normalizedProfileImage, cookieOptions);
      localStorage.setItem("profileImage", normalizedProfileImage);
    } else {
      Cookies.remove("profileImage");
      localStorage.removeItem("profileImage");
    }
    const userId = String(data.user?.id || data.user?._id || "");
    Cookies.set("userId", userId, cookieOptions);
    Cookies.set("cartScope", `user:${userId || data.user.email || fallbackMobile}`, cookieOptions);
    localStorage.setItem("userId", userId);
    localStorage.setItem("cartScope", `user:${userId || data.user.email || fallbackMobile}`);

    window.dispatchEvent(new CustomEvent("user-logged-in"));
    window.location.replace(nextPath.startsWith("/") ? nextPath : `/${nextPath}`);
  };

  const validateMobile = () => {
    const normalized = mobile.replace(/\D/g, "");
    if (normalized.length !== 10) {
      toast.error("Please enter a valid 10 digit mobile number");
      return null;
    }
    return normalized;
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const normalizedMobile = validateMobile();
    if (!normalizedMobile) return;

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/user/send-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactNo: normalizedMobile }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Unable to send OTP");

      setOtp("");
      setOtpSessionId(data.sessionId || "");
      setStep("otp");
    } catch (err: any) {
      toast.error(err.message || "Unable to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!otpSessionId) {
      toast.error("Please request OTP again");
      return;
    }

    const normalizedMobile = validateMobile();
    if (!normalizedMobile) return;

    setLoading(true);
    try {
      const verifyRes = await fetch(`${API_URL}/auth/user/verify-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: otpSessionId,
          otp,
        }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyData?.message || "Invalid OTP");
      }

      const res = await fetch(`${API_URL}/auth/user/mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactNo: normalizedMobile,
          otpSessionId,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        completeLogin(data, normalizedMobile);
        return;
      }

      if (data?.message === "Name and email are required") {
        setStep("profile");
        return;
      }

      throw new Error(data?.message || "Login failed");
    } catch (err: any) {
      toast.error(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const normalizedMobile = validateMobile();
    if (!normalizedMobile) return;

    if (!name.trim() || !email.trim()) {
      toast.error("Name and email are required");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/user/mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactNo: normalizedMobile,
          otpSessionId,
          name: name.trim(),
          email: email.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Login failed");

      completeLogin(data, normalizedMobile);
    } catch (err: any) {
      toast.error(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Topbar />
      <div className={styles.page}>
        <div className={styles.splitCard}>
          <div className={styles.imagePane}>
            <Image
              src={step === "otp" ? otpIllustration : step === "profile" ? registerIllustration : illustration}
              alt="Login"
              className={styles.heroImage}
              priority
            />
          </div>

          <div className={styles.formPane}>
            <div className={styles.formCard}>
              {step !== "mobile" && (
                <button
                  className={styles.backBtn}
                  onClick={() => {
                    if (step !== "profile") setOtpSessionId("");
                    setStep(step === "profile" ? "otp" : "mobile");
                  }}
                >
                  ←
                </button>
              )}

              {step === "mobile" && (
                <>
                  <h1 className={styles.title}>Sign in to continue</h1>
                  <p className={styles.subtitle}>Enter 10 digit mobile no.</p>

                  <form onSubmit={handleSendOtp}>
                    <div className={styles.mobileRow}>
                      <span className={styles.countryCode}>+91</span>
                      <input
                        className={styles.mobileInput}
                        placeholder="Mobile Number"
                        value={mobile}
                        maxLength={10}
                        inputMode="numeric"
                        autoFocus
                        onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                      />
                    </div>

                    <button type="submit" className={styles.primaryBtn} disabled={loading}>
                      {loading ? "Sending..." : "Get Verification Code"}
                    </button>
                  </form>
                </>
              )}

              {step === "otp" && (
                <>
                  <h2 className={styles.modalTitle}>Verify mobile number</h2>
                  <p className={styles.modalText}>Enter the OTP sent to your mobile number</p>
                  <form onSubmit={handleConfirmOtp}>
                    <input
                      className={styles.otpInput}
                      maxLength={6}
                      inputMode="numeric"
                      placeholder="______"
                      value={otp}
                      autoFocus
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    />
                    <button type="submit" className={styles.primaryBtn} disabled={loading}>
                      {loading ? "Please wait..." : "Confirm OTP"}
                    </button>
                  </form>
                </>
              )}

              {step === "profile" && (
                <>
                  <h2 className={styles.modalTitle}>Add Your Information</h2>
                  <form onSubmit={handleContinue}>
                    <input
                      className={styles.textInput}
                      placeholder="Full Name"
                      value={name}
                      autoFocus
                      onChange={(e) => setName(e.target.value)}
                    />
                    <input
                      className={styles.textInput}
                      placeholder="Enter your email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <button type="submit" className={styles.primaryBtn} disabled={loading}>
                      {loading ? "Please wait..." : "Continue"}
                    </button>
                  </form>
                </>
              )}

              <p className={styles.terms}>
               
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
