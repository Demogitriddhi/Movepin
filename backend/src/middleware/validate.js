import { AppError } from '../utils/errors.js';

/** Validates request parts; handlers read the parsed result from req.valid, never the raw input. */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = { ...req.valid };
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      if (part === 'params') throw new AppError(404, 'NOT_FOUND', 'Record not found.');
      const fields = {};
      for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
      throw new AppError(422, 'VALIDATION_FAILED', Object.values(fields)[0], { fields });
    }
    req.valid[part] = result.data;
  }
  next();
};
