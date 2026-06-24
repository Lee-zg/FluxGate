import { Box } from "@mui/material";

export const FluxGateLogo = () => (
  <Box
    aria-hidden="true"
    component="svg"
    focusable="false"
    viewBox="0 0 48 48"
    sx={{ display: "block", height: 36, width: 36 }}
  >
    <defs>
      <linearGradient id="fluxgate-logo-gradient" x1="6" x2="42" y1="7" y2="42">
        <stop offset="0%" stopColor="#22c7b8" />
        <stop offset="54%" stopColor="#4f8cff" />
        <stop offset="100%" stopColor="#8b5cf6" />
      </linearGradient>
    </defs>
    <path
      d="M24 4 39.5 12.8v22.4L24 44 8.5 35.2V12.8L24 4Z"
      fill="url(#fluxgate-logo-gradient)"
      opacity="0.96"
    />
    <path
      d="M17 15.5h14a3.5 3.5 0 0 1 3.5 3.5v10a3.5 3.5 0 0 1-3.5 3.5H17A3.5 3.5 0 0 1 13.5 29V19A3.5 3.5 0 0 1 17 15.5Z"
      fill="rgba(5, 19, 23, 0.74)"
      stroke="rgba(255,255,255,0.5)"
      strokeWidth="1.4"
    />
    <path
      d="M11 24h10m6 0h10M20.5 18.5 27.5 24l-7 5.5"
      fill="none"
      stroke="#ffffff"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
    />
  </Box>
);
