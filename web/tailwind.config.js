/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#5c4636",
        cream: "#fff6ea",
        blush: "#ff8fab",
        leaf: "#7bc67e",
        butter: "#ffd56a",
        sky: "#8ecaff",
      },
      fontFamily: {
        display: ["Fredoka", "ui-rounded", "Trebuchet MS", "sans-serif"],
        body: ["Nunito", "ui-rounded", "Trebuchet MS", "sans-serif"],
      },
      boxShadow: {
        card: "0 12px 30px rgba(214, 150, 170, 0.18)",
      },
    },
  },
  plugins: [],
};
