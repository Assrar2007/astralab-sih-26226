import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger';

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: 'border-cyan-400 bg-cyan-400 text-slate-950 hover:bg-cyan-300',
  secondary: 'border-slate-600 bg-slate-800/80 text-slate-100 hover:border-cyan-400/60',
  danger: 'border-rose-500/45 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20',
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }
> = ({ variant = 'secondary', className = '', type = 'button', ...rest }) => (
  <button
    type={type}
    className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_STYLES[variant]} ${className}`}
    {...rest}
  />
);

export const Panel: React.FC<{
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, description, actions, className = '', children }) => (
  <section className={`panel p-4 sm:p-5 ${className}`}>
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {description && <p className="mt-0.5 max-w-3xl text-xs text-slate-400">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
    {children}
  </section>
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; note?: React.ReactNode }> = ({
  label,
  value,
  note,
}) => (
  <div className="panel-subtle min-w-0 p-3">
    <div className="text-xs text-slate-400">{label}</div>
    <div className="metric-value mt-0.5 text-xl font-semibold text-white">{value}</div>
    {note && <div className="mt-0.5 text-xs text-slate-400">{note}</div>}
  </div>
);

export const Field: React.FC<{ label: string; children: React.ReactElement; className?: string }> = ({
  label,
  children,
  className = '',
}) => (
  <label className={`block text-xs text-slate-300 ${className}`}>
    <span className="mb-1 block">{label}</span>
    {children}
  </label>
);

export const EmptyState: React.FC<{ title: string; children: React.ReactNode; action?: React.ReactNode }> = ({
  title,
  children,
  action,
}) => (
  <div className="rounded-lg border border-dashed border-slate-600 px-4 py-8 text-center">
    <p className="text-sm font-semibold text-slate-100">{title}</p>
    <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">{children}</p>
    {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
  </div>
);
