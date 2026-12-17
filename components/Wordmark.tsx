/** form. — lowercase, bold, slightly italic, with a restrained ice-blue dot. */
export default function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size }} aria-label="form.">
      form<span className="dot">.</span>
    </span>
  );
}
