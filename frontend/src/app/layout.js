import "./globals.css";

export const metadata = {
  title: "VP-ANPR | Vietnam License Plate Detection",
  description: "Real-time Vietnamese license plate detection and OCR system using RTSP cameras and YOLOv5 AI",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
