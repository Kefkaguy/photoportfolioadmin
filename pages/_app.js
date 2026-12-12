import "@/styles/globals.css"
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google"

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-instrument-serif",
})

const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-mono",
})

export default function App({ Component, pageProps }) {
  return (
    <>
      <style jsx global>{`
        :root {
          --font-instrument-serif: ${instrumentSerif.style.fontFamily};
          --font-geist: ${geist.style.fontFamily};
          --font-geist-mono: ${geistMono.style.fontFamily};
        }
      `}</style>
      <div className={`${instrumentSerif.variable} ${geist.variable} ${geistMono.variable}`}>
        <Component {...pageProps} />
      </div>
    </>
  )
}
