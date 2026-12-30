const PATHS = {
  card: ['M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M2 10h20', 'M6 15h4'],
  shield: ['M12 3l8 3v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6z', 'M9 12l2.2 2.2L15.5 10'],
  exchange: ['M4 9h13l-3.5-3.5', 'M20 15H7l3.5 3.5'],
  transfer: ['M3 10l9-6 9 6z', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M3 20h18'],
};

/** Filled icons, like the ones of the original store. */
const SOLID = {
  truck: 'M1 5h13v11H9.8a3 3 0 0 0-5.6 0H1zM15 8h4l4 4.5V16h-1.2a3 3 0 0 0-5.6 0H15zM7 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM19 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  payment: 'M2 4h20a1 1 0 0 1 1 1v3H1V5a1 1 0 0 1 1-1zM1 11h22v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1zM4 15v2h6v-2z',
  lock: 'M12 1a5 5 0 0 0-5 5v4H5.500a1.500 1.500 0 0 0-1.500 1.500v9A1.500 1.500 0 0 0 5.500 22h13a1.500 1.500 0 0 0 1.500-1.500v-9a1.500 1.500 0 0 0-1.500-1.500H17V6a5 5 0 0 0-5-5zM9.500 6a2.500 2.500 0 0 1 5 0v4h-5z',
  cart: 'M1 3h3.600l.7 3H22a1 1 0 0 1 1 1.200l-1.600 7a1 1 0 0 1-1 .8H7.400l.4 2H20v2H6.200L3 5H1zM8 19.500a1.750 1.750 0 1 0 0 3.500 1.750 1.750 0 0 0 0-3.500zM18 19.500a1.750 1.750 0 1 0 0 3.500 1.750 1.750 0 0 0 0-3.500z',
  phone: 'M6.600 2.200l3 .6 1.500 4.600-2.300 2.100a13 13 0 0 0 5.700 5.700l2.100-2.300 4.600 1.500.6 3a3 3 0 0 1-3 3.600C10 21 3 14 3 5.200a3 3 0 0 1 3.600-3z',
  mail: 'M2 4h20a1 1 0 0 1 1 1v.800L12 13 1 5.800V5a1 1 0 0 1 1-1zM1 8.200l11 7.200 11-7.200V19a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1z',
  pin: 'M12 1.500a7.500 7.500 0 0 0-7.500 7.500c0 5.600 7.500 13.500 7.500 13.500S19.500 14.600 19.500 9A7.500 7.500 0 0 0 12 1.500zM12 6.300a2.700 2.700 0 1 1 0 5.400 2.700 2.700 0 0 1 0-5.400z',
  like: 'M2 10h4v11H2zM8 10l4-8a2.500 2.500 0 0 1 2.500 2.500V9H20a2 2 0 0 1 2 2.300l-1.300 8A2 2 0 0 1 18.700 21H8z',
};

export function SolidIcon({ name, size = 20 }: { name: keyof typeof SOLID; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd">
      <path d={SOLID[name]} />
    </svg>
  );
}

export default function StoreIcon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}
