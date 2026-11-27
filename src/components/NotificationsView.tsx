import React from 'react';
import { AlertTriangle, Bell, CheckSquare, Clock } from 'lucide-react';
import type { NotificationItem } from '../types/campus';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onNavigateTarget: (targetType: 'mou' | 'application') => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onNavigateTarget,
}) => {
  const criticalCount = notifications.filter((n) => n.severity === 'critical').length;
  const warningCount = notifications.filter((n) => n.severity === 'warning').length;
  const infoCount = notifications.filter((n) => n.severity === 'info').length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Critical / Expired</p>
          <p className="font-mono-num text-2xl font-bold text-red-700 mt-1">{criticalCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Expiring Within 90 Days</p>
          <p className="font-mono-num text-2xl font-bold text-amber-700 mt-1">{warningCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Approvals &amp; Applications</p>
          <p className="font-mono-num text-2xl font-bold text-blue-700 mt-1">{infoCount}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Automated Renewal Deadlines &amp; Workflow Alerts
          </h2>
          <span className="text-xs font-mono-num text-slate-500">
            {notifications.length} active alerts
          </span>
        </div>

        {notifications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-6 h-6 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-800">All agreements and workflows are current</p>
            <p className="text-xs text-slate-500">
              No upcoming MoU expirations within 90 days or pending approvals in your scope.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {n.severity === 'critical' ? (
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  ) : n.severity === 'warning' ? (
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  ) : (
                    <CheckSquare className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                      <span className="text-[11px] text-slate-500">
                        · {n.department} · {n.school}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTarget(n.targetType)}
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {n.targetType === 'mou' ? 'Open MoU Registry' : 'Review Application'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
