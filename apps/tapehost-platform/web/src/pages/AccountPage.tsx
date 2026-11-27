import { useAuth } from '../auth/AuthContext';

export function AccountPage() {
  const { user } = useAuth();
  return (
    <div>
      <h2>Account</h2>
      <div className="card">
        <p>
          <strong>Email</strong>
          <br />
          {user?.email}
        </p>
        <p className="muted">User ID: {user?.id}</p>
      </div>
    </div>
  );
}