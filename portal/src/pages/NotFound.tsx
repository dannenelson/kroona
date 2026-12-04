import { Link } from 'react-router';

export function NotFound() {
  return (
    <div className="page">
      <h1 className="page-title">Sidan finns inte</h1>
      <p className="muted"><Link to="/">Till Källor och inläsningar</Link></p>
    </div>
  );
}
