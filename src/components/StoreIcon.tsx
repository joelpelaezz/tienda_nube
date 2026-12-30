const PATHS = {
  shipping: ['M3 6h11v10H3z', 'M14 10h4l3 3v3h-7z', 'M7 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M18 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  card: ['M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M2 10h20', 'M6 15h4'],
  shield: ['M12 3l8 3v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6z', 'M9 12l2.2 2.2L15.5 10'],
  exchange: ['M4 9h13l-3.5-3.5', 'M20 15H7l3.5 3.5'],
  transfer: ['M3 10l9-6 9 6z', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M3 20h18'],
};

export default function StoreIcon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}
