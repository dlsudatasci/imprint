import { Html, Head, Main, NextScript } from "next/document";

/** States the pages' language, so a screen reader uses the right voice. */
export default function Document() {
  return (
    <Html lang="en">
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
