'use client';

import type { SelectHTMLAttributes } from 'react';

/** Filter that applies as soon as it changes. */
export default function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(event) => event.currentTarget.form?.requestSubmit()} />;
}
