import "server-only";
import { hash } from "bcryptjs";

const BCRYPT_COST = 12;

export const hashPassword = (password: string) => hash(password, BCRYPT_COST);
