import ApiError from '../utils/ApiError.js';

const VALIDATION_ERROR_MESSAGE = 'Validation failed';
const UNKNOWN_FIELD_MESSAGE = 'Unknown field is not allowed';

function formatValidationIssues(issues, section) {
  return issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys' && Array.isArray(issue.keys)) {
      return issue.keys.map((key) => ({
        field: key,
        message: UNKNOWN_FIELD_MESSAGE,
      }));
    }

    const field = issue.path.length > 0 ? issue.path.join('.') : section;
    return [{ field, message: issue.message }];
  });
}

/**
 * Create middleware that validates request body, route parameters and query
 * parameters with Zod schemas. Valid values are stored in req.validated.
 * Original request objects are left unchanged.
 */
export function validate({ body, params, query } = {}) {
  const schemas = [
    ['body', body],
    ['params', params],
    ['query', query],
  ];

  return function validateRequest(req, _res, next) {
    const errors = [];
    const validated = {};

    for (const [section, schema] of schemas) {
      if (!schema) {
        continue;
      }

      const result = schema.safeParse(req[section]);

      if (!result.success) {
        errors.push(...formatValidationIssues(result.error.issues, section));
        continue;
      }

      validated[section] = result.data;
    }

    if (errors.length > 0) {
      next(new ApiError(400, VALIDATION_ERROR_MESSAGE, errors));
      return;
    }

    req.validated = validated;
    next();
  };
}

export default validate;
