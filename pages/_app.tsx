import "@/styles/globals.css";
import type { AppProps } from "next/app";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { enforceDashboardSession, keepSessionAlive } from "@/lib/sessionKeeper";
import AnimatedCursor from "react-animated-cursor";

// Contexts
import { CartProvider } from "@/context/CartContext";
import { UserProvider } from "@/context/UserContext";
import { OrderProvider } from "@/context/OrderContext";
import { TopbarProfileProvider } from "@/context/TopbarProfileContext";
import { ToastProvider } from "@/context/ToastContext";
import { ConfirmProvider } from "@/context/ConfirmContext";
import { CallProvider } from "@/context/CallContext";

// Global Loader
import { LoaderProvider } from "@/components/global/LoderProvider";
import CartToast from "@/components/common/CartToast";
import IncomingCallPopup from "@/components/chat/IncomingCallPopup";

export default function App({ Component, pageProps }: AppProps) {
  const [isDesktop, setIsDesktop] = useState(false);
  const router = useRouter();

  // Logins last 30 days, and an open dashboard closes once its session is
  // gone (logged out elsewhere, expired, or another account signed in).
  useEffect(() => {
    const check = () => {
      keepSessionAlive();
      enforceDashboardSession();
    };
    check();
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    router.events.on("routeChangeComplete", check);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("user-logged-out", enforceDashboardSession);
    const timer = setInterval(check, 60 * 1000);
    return () => {
      router.events.off("routeChangeComplete", check);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("user-logged-out", enforceDashboardSession);
      clearInterval(timer);
    };
  }, [router.events]);

  useEffect(() => {
    const checkScreen = () => {
      setIsDesktop(window.innerWidth >= 768);
    };

    checkScreen();
    window.addEventListener("resize", checkScreen);

    return () => window.removeEventListener("resize", checkScreen);
  }, []);

  return (
    <ToastProvider>
      <ConfirmProvider>
        <UserProvider>
          <TopbarProfileProvider>
            <CartProvider>
              <OrderProvider>
                <LoaderProvider>
                  <CallProvider>
                    <Component {...pageProps} />
                    <CartToast />
                    <IncomingCallPopup />
                  </CallProvider>

                {/* Optional cursor */}
                {/* {isDesktop && (
                  <AnimatedCursor
                    innerSize={12}
                    outerSize={20}
                    color="79, 70, 229"
                    outerAlpha={0.3}
                    innerScale={0.7}
                    outerScale={2}
                  />
                )} */}
                </LoaderProvider>
              </OrderProvider>
            </CartProvider>
          </TopbarProfileProvider>
        </UserProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
