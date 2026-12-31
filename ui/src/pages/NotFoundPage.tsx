import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="card enter">
      <h1>Page not found</h1>
      <p className="muted">That page is not part of this project.</p>
      <Link className="btn btn-primary" to="/">Back to the overview</Link>
    </section>
  );
}
