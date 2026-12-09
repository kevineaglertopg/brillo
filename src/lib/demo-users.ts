/** The seeded demo accounts: the only ones that can be entered without a password. */
export const DEMO_USERS = [
  { email: 'anfitriona@demo.cl', role: 'client', name: 'Sofía Ramírez' },
  { email: 'administrador@demo.cl', role: 'client', name: 'Rodrigo Pérez · Andes Stays' },
  { email: 'marta@demo.cl', role: 'cleaner', name: 'Marta Soto' },
  { email: 'camila@demo.cl', role: 'cleaner', name: 'Camila Núñez' },
  { email: 'diego@demo.cl', role: 'cleaner', name: 'Diego Araya' },
  { email: 'soporte@demo.cl', role: 'support', name: 'Laura · Soporte Naki' },
  { email: 'admin@demo.cl', role: 'admin', name: 'Admin Naki' },
] as const;

export const DEMO_EMAILS: string[] = DEMO_USERS.map((u) => u.email);
