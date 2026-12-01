// Guard used by every script that may write test data: the database name must
// end in "_test".

export const isTestDatabaseName = (name) =>
  typeof name === "string" && /^.+_test$/.test(name);

export const assertTestDatabaseName = (name) => {
  if (!isTestDatabaseName(name)) {
    throw new Error(
      `Refusing to use database "${name ?? ""}" for tests: its name must end in "_test".`,
    );
  }
  return name;
};
