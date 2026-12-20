// The database's migrations (migrations/*.sql), each [{ name, statements }], bundled into the Worker when it's built
// (.tools/workers/build.mjs writes them here for the build, then puts this back), for functions/_migrate.js to apply any
// production hasn't had yet. null (as here, in the repository and the local test stack): none bundled, nothing applied
// (the tests and the local stack apply migrations/ themselves).
export const MIGRATIONS = null;
