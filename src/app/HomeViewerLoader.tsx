"use client";

import dynamic from "next/dynamic";

// `ssr: false` hanya boleh dipakai di Client Component, karena itu loader ini terpisah dari page.tsx.
const HomeViewer = dynamic(() => import("./HomeViewer"), { ssr: false });

export default function HomeViewerLoader() {
  return <HomeViewer />;
}
