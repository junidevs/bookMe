/** Local accounts. Any password works; this server never runs outside localhost. */
export const accounts: Readonly<Record<string, { name: string; email: string }>> = {
  anna: { name: 'Anna Kowalczyk', email: 'anna@studiofala.example' },
  olek: { name: 'Olek Nowicki', email: 'olek@example.test' },
  /** Staff of Studio Fala once anna invites this address. */
  ola: { name: 'Ola Wiśniewska', email: 'ola@studiofala.example' },
};
