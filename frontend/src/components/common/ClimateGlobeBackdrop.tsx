import "./ClimateGlobeBackdrop.css";

export const ClimateGlobeBackdrop = () => (
  <div className="climate-globe-backdrop" aria-hidden="true">
    <div className="climate-globe-backdrop__halo" />
    <div className="climate-globe-backdrop__orbit climate-globe-backdrop__orbit--one" />
    <div className="climate-globe-backdrop__orbit climate-globe-backdrop__orbit--two" />
    <div className="climate-globe-backdrop__globe">
      <div className="climate-globe-backdrop__surface">
        <svg viewBox="0 0 480 480" focusable="false">
          <defs>
            <clipPath id="climate-globe-clip">
              <circle cx="240" cy="240" r="224" />
            </clipPath>
            <linearGradient id="climate-globe-water" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a0d8ce" />
              <stop offset="52%" stopColor="#469eaa" />
              <stop offset="100%" stopColor="#245f7b" />
            </linearGradient>
            <linearGradient id="climate-globe-land" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d2d892" />
              <stop offset="48%" stopColor="#79b585" />
              <stop offset="100%" stopColor="#3e7f70" />
            </linearGradient>
            <radialGradient id="climate-globe-heat">
              <stop offset="0%" stopColor="#e86c4f" stopOpacity=".86" />
              <stop offset="60%" stopColor="#f1aa62" stopOpacity=".48" />
              <stop offset="100%" stopColor="#f1aa62" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="climate-globe-rain">
              <stop offset="0%" stopColor="#2d9fc0" stopOpacity=".78" />
              <stop offset="100%" stopColor="#2d9fc0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="240" cy="240" r="224" fill="url(#climate-globe-water)" />
          <g clipPath="url(#climate-globe-clip)">
            <g className="climate-globe-backdrop__grid">
              <ellipse cx="240" cy="240" rx="218" ry="82" />
              <ellipse cx="240" cy="240" rx="218" ry="154" />
              <ellipse cx="240" cy="240" rx="112" ry="218" />
              <ellipse cx="240" cy="240" rx="190" ry="218" />
              <path d="M16 240h448M38 151h404M38 329h404" />
            </g>
            <g className="climate-globe-backdrop__continents" fill="url(#climate-globe-land)">
              <path d="M76 113 101 83l38-14 26 12 8 24-19 15 9 18-23 13-7 27-24 8-14 31-17-8-4-29-19-20 8-28-13-19 15-20Zm66 95 23-13 20 16 8 35-14 29-8 43-21 39-13-22-4-40-18-24 9-36-10-23 8-19 20-5Zm145-132 38 3 22 16 31 6 29 20-7 22-23 6-11 21-24-6-15 19-30-9-14 12-26-15-21-1-12-22 15-14-4-25 23-12 3-21 26 0Zm-9 125 27-14 32 13 16 24 24 9 15 26-18 15-31-3-16 24-23 2-11 28-23 6-10 27-24-14-3-30-14-15 7-24-10-21 20-19 2-25 40-9Zm87 116 23-11 24 15-9 21-25 12-19-15 6-22Z" />
              <path d="m191 82 23-10 25 9 8 21-21 8-22-10-13-18Zm46 294 24-7 20 17-13 25-22-4-9-31Z" />
            </g>
            <g className="climate-globe-backdrop__zones">
              <ellipse cx="218" cy="184" rx="64" ry="43" fill="url(#climate-globe-heat)" />
              <ellipse cx="300" cy="278" rx="74" ry="48" fill="url(#climate-globe-heat)" />
              <ellipse cx="123" cy="286" rx="67" ry="46" fill="url(#climate-globe-rain)" />
            </g>
            <g className="climate-globe-backdrop__climate-lines">
              <path d="M50 272c46-28 73 14 112-4s63-35 103-13 64 34 104 5 61-20 88-4" />
              <path d="M70 300c39-19 64 16 101 3s69-33 106-13 63 27 97 3 61-17 91-2" />
              <path d="M104 177c36-18 55 12 88 1s56-27 86-9 48 22 77 4 48-13 73-3" />
            </g>
            <g className="climate-globe-backdrop__signals">
              <circle cx="272" cy="190" r="5" />
              <circle cx="190" cy="264" r="4" />
              <circle cx="332" cy="286" r="4" />
            </g>
          </g>
          <circle className="climate-globe-backdrop__rim" cx="240" cy="240" r="224" />
        </svg>
      </div>
    </div>
    <div className="climate-globe-backdrop__spark climate-globe-backdrop__spark--one" />
    <div className="climate-globe-backdrop__spark climate-globe-backdrop__spark--two" />
  </div>
);
