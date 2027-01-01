import { Lightbulb, Microscope, Radar, Ruler } from 'lucide-react';

// Research modules live in the dashboard app, served at /analytics on the same address (one PWA).
// Plain <a>, not <Link>: these pages belong to another Next app.
const DASHBOARD_URL = (process.env.NEXT_PUBLIC_DASHBOARD_URL || '/analytics').replace(/\/$/, '');

const MODULES = [
  { path: '/disease-detection', label: 'Disease', icon: Microscope, plantTool: true },
  { path: '/growth-forecast', label: 'Measure', icon: Ruler, plantTool: true },
  { path: '/digital-twin', label: 'Health', icon: Radar, plantTool: false },
  { path: '/advisory', label: 'Ask', icon: Lightbulb, plantTool: true },
];

/** Module tiles. With a plantId: only the tools used on one plant, carrying its ID. */
export default function ModuleLinks({ plantId }: { plantId?: string }) {
  const items = plantId ? MODULES.filter((m) => m.plantTool) : MODULES;
  const query = plantId ? `?plant=${encodeURIComponent(plantId)}` : '';

  return (
    <nav aria-label="Modules" className={`grid gap-2 ${plantId ? 'grid-cols-3' : 'grid-cols-4'}`}>
      {items.map(({ path, label, icon: Icon }) => (
        <a
          key={path}
          href={`${DASHBOARD_URL}${path}${query}`}
          className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-border-light bg-white px-1 py-3 text-primary shadow-sm transition-colors hover:border-primary/30 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Icon className="h-6 w-6" aria-hidden />
          <span className="text-xs font-bold text-text-primary">{label}</span>
        </a>
      ))}
    </nav>
  );
}
