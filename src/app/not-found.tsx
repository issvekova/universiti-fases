import Link from "next/link";
export default function Page() {
  return (
    <div className="error-page">
      <h1>Эта страница пока не найдена</h1>
      <Link className="button primary" href="/">
        На главную
      </Link>
    </div>
  );
}
