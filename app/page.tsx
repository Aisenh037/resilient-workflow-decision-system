'use client';

import { useState, useEffect } from 'react';

interface Request {
  requestId: string;
  workflowId: string;
  workflowName: string;
  currentState: string;
  createdAt: string;
  completedAt: string | null;
}

interface Workflow {
  id: string;
  name: string;
  description: string | null;
  _count: {
    rules: number;
    requests: number;
  };
}

export default function Dashboard() {
  const [requests, setRequests] = useState<Request[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    total: 0,
    approved: 0,
    rejected: 0,
    pending: 0,
    manualReview: 0,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [requestsRes, workflowsRes] = await Promise.all([
        fetch('/api/requests?limit=20'),
        fetch('/api/workflows'),
      ]);

      const requestsData = await requestsRes.json();
      const workflowsData = await workflowsRes.json();

      setRequests(requestsData.data || []);
      setWorkflows(workflowsData || []);

      const newStats = {
        total: requestsData.pagination?.total || 0,
        approved: 0,
        rejected: 0,
        pending: 0,
        manualReview: 0,
      };

      (requestsData.data || []).forEach((r: Request) => {
        switch (r.currentState) {
          case 'APPROVED':
            newStats.approved++;
            break;
          case 'REJECTED':
            newStats.rejected++;
            break;
          case 'MANUAL_REVIEW':
            newStats.manualReview++;
            break;
          default:
            newStats.pending++;
        }
      });

      setStats(newStats);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStateColor = (state: string) => {
    switch (state) {
      case 'APPROVED':
        return '#22c55e';
      case 'REJECTED':
        return '#ef4444';
      case 'MANUAL_REVIEW':
        return '#f59e0b';
      case 'FAILED':
        return '#6b7280';
      case 'PROCESSING':
        return '#3b82f6';
      default:
        return '#6b7280';
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem' }}>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ marginBottom: '1rem', color: '#1a1a2e' }}>System Overview</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          <StatCard label="Total Requests" value={stats.total} color="#3b82f6" />
          <StatCard label="Approved" value={stats.approved} color="#22c55e" />
          <StatCard label="Rejected" value={stats.rejected} color="#ef4444" />
          <StatCard label="Pending Review" value={stats.pending} color="#f59e0b" />
          <StatCard label="Manual Review" value={stats.manualReview} color="#8b5cf6" />
        </div>
      </div>

      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ marginBottom: '1rem', color: '#1a1a2e' }}>Active Workflows</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
          {workflows.map((workflow) => (
            <div
              key={workflow.id}
              style={{
                background: 'white',
                padding: '1.5rem',
                borderRadius: '8px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
              }}
            >
              <h3 style={{ margin: '0 0 0.5rem', color: '#1a1a2e' }}>{workflow.name}</h3>
              <p style={{ color: '#6b7280', margin: '0 0 1rem' }}>
                {workflow.description || 'No description'}
              </p>
              <div style={{ display: 'flex', gap: '1rem', fontSize: '0.875rem' }}>
                <span style={{ color: '#3b82f6' }}>Rules: {workflow._count.rules}</span>
                <span style={{ color: '#8b5cf6' }}>Requests: {workflow._count.requests}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 style={{ marginBottom: '1rem', color: '#1a1a2e' }}>Recent Requests</h2>
        <div style={{ background: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: '#374151' }}>Request ID</th>
                <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: '#374151' }}>Workflow</th>
                <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: '#374151' }}>State</th>
                <th style={{ padding: '1rem', textAlign: 'left', fontWeight: 600, color: '#374151' }}>Created</th>
              </tr>
            </thead>
            <tbody>
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: '2rem', textAlign: 'center', color: '#6b7280' }}>
                    No requests yet
                  </td>
                </tr>
              ) : (
                requests.map((request) => (
                  <tr key={request.requestId} style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.875rem' }}>
                      {request.requestId.substring(0, 8)}...
                    </td>
                    <td style={{ padding: '1rem' }}>{request.workflowName}</td>
                    <td style={{ padding: '1rem' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.25rem 0.75rem',
                          borderRadius: '9999px',
                          fontSize: '0.75rem',
                          fontWeight: 500,
                          background: `${getStateColor(request.currentState)}20`,
                          color: getStateColor(request.currentState),
                        }}
                      >
                        {request.currentState}
                      </span>
                    </td>
                    <td style={{ padding: '1rem', color: '#6b7280', fontSize: '0.875rem' }}>
                      {new Date(request.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ marginTop: '2rem' }}>
        <h2 style={{ marginBottom: '1rem', color: '#1a1a2e' }}>Quick Actions</h2>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <a
            href="/dashboard/requests/new"
            style={{
              display: 'inline-block',
              padding: '0.75rem 1.5rem',
              background: '#3b82f6',
              color: 'white',
              borderRadius: '6px',
              textDecoration: 'none',
              fontWeight: 500,
            }}
          >
            Create New Request
          </a>
          <a
            href="/dashboard/workflows/new"
            style={{
              display: 'inline-block',
              padding: '0.75rem 1.5rem',
              background: '#8b5cf6',
              color: 'white',
              borderRadius: '6px',
              textDecoration: 'none',
              fontWeight: 500,
            }}
          >
            Create Workflow
          </a>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      style={{
        background: 'white',
        padding: '1.5rem',
        borderRadius: '8px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
        borderLeft: `4px solid ${color}`,
      }}
    >
      <p style={{ margin: 0, color: '#6b7280', fontSize: '0.875rem' }}>{label}</p>
      <p style={{ margin: '0.5rem 0 0', fontSize: '2rem', fontWeight: 700, color }}>
        {value}
      </p>
    </div>
  );
}
