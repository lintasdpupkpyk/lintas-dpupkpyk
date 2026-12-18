"use client";

import dynamic from "next/dynamic";

const HomeViewer = dynamic(() => import("./HomeViewer"), { ssr: false });

export default function HomeViewerLoader() {
  return <HomeViewer />;
}
