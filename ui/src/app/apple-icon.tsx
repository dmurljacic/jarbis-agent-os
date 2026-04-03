import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          height: "100%",
          width: "100%",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(160deg, #0b0f14 0%, #14342b 100%)",
          color: "#f7f6f2",
          fontSize: 74,
          fontWeight: 700,
          letterSpacing: "-0.08em",
          borderRadius: 36,
        }}
      >
        J
      </div>
    ),
    size,
  );
}
