import { SetMetadata } from '@nestjs/common';
import { RolStaff } from '../shared';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: RolStaff[]) => SetMetadata(ROLES_KEY, roles);
