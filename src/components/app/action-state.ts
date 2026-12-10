/** Result of a dashboard Server Action, consumed by <ActionForm> through useActionState. */
export type ActionState<D = unknown> =
  | { ok: true; message?: string; data?: D }
  | { ok: false; error: string; field?: string; data?: D }
  | null;

export type FormAction<D = unknown> = (prev: ActionState<D>, formData: FormData) => Promise<ActionState<D>>;

export const fail = (error: string, field?: string): ActionState<never> => ({ ok: false, error, field });
