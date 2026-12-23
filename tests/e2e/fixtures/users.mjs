/**
 * Fictional accounts used only inside the isolated test database.
 * No credential here belongs to a real person or system.
 */
export const E2E_PASSWORD = 'Harbor-Lantern-42';

export const USERS = {
  admin: {
    key: 'admin',
    name: 'Nadia Osei',
    role: 'admin',
    email: () => 'nadia.osei@incidentflow.test',
  },
  engineerA: {
    key: 'engineerA',
    name: 'Tomas Silva',
    role: 'engineer',
    email: () => 'tomas.silva@incidentflow.test',
  },
  engineerB: {
    key: 'engineerB',
    name: 'Hana Kobayashi',
    role: 'engineer',
    email: () => 'hana.kobayashi@incidentflow.test',
  },
  engineerC: {
    key: 'engineerC',
    name: 'Owen Whitfield',
    role: 'engineer',
    email: () => 'owen.whitfield@incidentflow.test',
  },
  inactive: {
    key: 'inactive',
    name: 'Ruth Anders',
    role: 'engineer',
    email: () => 'ruth.anders@incidentflow.test',
  },
};

export const SEEDED_USER_KEYS = Object.keys(USERS);
