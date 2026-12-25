module.exports = { testEnvironment: 'node', testMatch: ['<rootDir>/test/**/*.e2e.ts', '<rootDir>/src/**/*.spec.ts'], testTimeout: 60000,
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.test.json', diagnostics: false }] }, setupFiles: ['<rootDir>/test/env.ts'] };
