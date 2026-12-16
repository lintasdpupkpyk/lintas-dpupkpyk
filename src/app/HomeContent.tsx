"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import homeContent from "./home-content";
import HomeAdvancedShowcase from "./HomeAdvancedShowcase";
import { r2Asset } from "@/lib/assets";

export default function HomeContent() {
  const [html, setHtml] = useState("");
  const [slotEl, setSlotEl] = useState<HTMLElement | null>(null);
  const router = useRouter();

  useEffect(() => {
    const updatedHtml = homeContent
      .replace(/assets\/([^"' ]+)/g, (_, filename: string) => r2Asset(filename))
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");

    setHtml(updatedHtml);

    let active = true;
    import("aos")
      .then((module) => {
        if (!active) return;
        module.default.init({ duration: 750, once: true, offset: 70 });
        module.default.refreshHard();
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!html) return;
    setSlotEl(document.getElementById("home-advanced-slot"));
  }, [html]);

  useEffect(() => {
    const container = document.querySelector(".lintas-home-content");
    if (!container) return;

    const protectedPaths = ["/statistika", "/persebaran", "/pemodelan-3d"];

    const handleFeatureClick = async (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a");
      if (!(link instanceof HTMLAnchorElement)) return;

      const url = new URL(link.href, window.location.origin);
      if (url.origin !== window.location.origin) return;

      const destination = protectedPaths.find(
        (path) => url.pathname === path || url.pathname.startsWith(`${path}/`)
      );
      if (!destination) return;

      event.preventDefault();
      const nextPath = `${url.pathname}${url.search}${url.hash}`;

      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        const data = await response.json();
        if (response.ok && data.authenticated === true) {
          router.push(nextPath);
        } else {
          router.push(`/login?redirect=${encodeURIComponent(nextPath)}`);
        }
      } catch {
        router.push(`/login?redirect=${encodeURIComponent(nextPath)}`);
      }
    };

    container.addEventListener("click", handleFeatureClick);
    return () => container.removeEventListener("click", handleFeatureClick);
  }, [html, router]);

  if (!html) return null;

  return (
    <div className="lintas-home-content">
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {slotEl ? createPortal(<HomeAdvancedShowcase />, slotEl) : null}
    </div>
  );
}
