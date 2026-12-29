'use client';

import { createContext, useContext } from 'react';
import { can, type Permission, type StaffRole } from '@/lib/permissions';

const RoleContext = createContext<StaffRole | null>(null);
export const RoleProvider = RoleContext.Provider;

export function useStaffRole(): StaffRole {
  const role = useContext(RoleContext);
  if (!role) throw new Error('useStaffRole needs the admin layout');
  return role;
}

/** Only hides what the role cannot use. The server checks the permission again. */
export const useCan = (permission: Permission) => can(useStaffRole(), permission);
