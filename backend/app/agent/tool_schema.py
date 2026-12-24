import math
from copy import deepcopy
from typing import Any


_ALLOWED_KEYS = {
    "type",
    "properties",
    "required",
    "items",
    "enum",
    "description",
    "title",
    "format",
    "minimum",
    "maximum",
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
    "pattern",
}


def _resolve_ref(ref: str, definitions: dict[str, Any]) -> dict[str, Any]:
    prefixes = ("#/$defs/", "#/definitions/")
    prefix = next((item for item in prefixes if ref.startswith(item)), None)
    if prefix is None:
        raise ValueError("Tool schema references are not local")
    target = definitions.get(ref[len(prefix) :])
    if not isinstance(target, dict):
        raise ValueError("Tool schema reference is unresolved")
    return target


def _clean_schema(
    schema: Any,
    definitions: dict[str, Any],
    references: frozenset[str] = frozenset(),
) -> dict[str, Any]:
    if not isinstance(schema, dict):
        raise ValueError("Tool schema must be an object")

    if "$ref" in schema:
        ref = schema["$ref"]
        if not isinstance(ref, str) or ref in references:
            raise ValueError("Tool schema reference is cyclic or invalid")
        resolved = dict(_resolve_ref(ref, definitions))
        for key, value in schema.items():
            if key != "$ref":
                resolved[key] = value
        return _clean_schema(resolved, definitions, references | {ref})

    node = dict(schema)
    for union_key in ("allOf", "oneOf", "anyOf"):
        if union_key in node:
            if union_key == "allOf":
                raise ValueError("Tool schema allOf is not supported")
            branches = node.pop(union_key)
            if not isinstance(branches, list) or not branches:
                raise ValueError("Tool schema union must not be empty")
            cleaned = [_clean_schema(branch, definitions, references) for branch in branches]
            non_null = [branch for branch in cleaned if branch.get("type") != "null"]
            if len(non_null) != 1:
                raise ValueError("Tool schema union has multiple value types")
            merged = dict(non_null[0])
            for key, value in node.items():
                if key in {"description", "title"}:
                    merged[key] = value
                elif key in _ALLOWED_KEYS or key == "exclusiveMinimum":
                    merged.setdefault(key, value)
            node = merged

    result: dict[str, Any] = {}
    for key, value in node.items():
        if key == "exclusiveMinimum":
            bound = value
            if isinstance(bound, (int, float)) and not isinstance(bound, bool):
                if node.get("type") == "integer":
                    result["minimum"] = math.floor(bound) + 1
            continue
        if key not in _ALLOWED_KEYS:
            continue
        if key == "type":
            if isinstance(value, list):
                non_null = [item for item in value if item != "null"]
                if len(non_null) != 1 or not isinstance(non_null[0], str):
                    raise ValueError("Tool schema type union is not supported")
                result["type"] = non_null[0]
            elif isinstance(value, str):
                result["type"] = value
            else:
                raise ValueError("Tool schema type is invalid")
        elif key == "properties":
            if not isinstance(value, dict):
                raise ValueError("Tool schema properties must be an object")
            result["properties"] = {
                name: _clean_schema(child, definitions, references)
                for name, child in value.items()
            }
        elif key == "items":
            result["items"] = _clean_schema(value, definitions, references)
        elif key == "required":
            if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
                raise ValueError("Tool schema required list is invalid")
            result["required"] = list(value)
        elif key == "enum":
            if not isinstance(value, list) or not value:
                raise ValueError("Tool schema enum is invalid")
            result["enum"] = list(value)
        else:
            result[key] = deepcopy(value)
    return result


def clean_tool_parameters(schema: dict[str, Any]) -> dict[str, Any]:
    original = deepcopy(schema)
    definitions: dict[str, Any] = {}
    for key in ("$defs", "definitions"):
        value = original.get(key)
        if isinstance(value, dict):
            definitions.update(value)
    cleaned = _clean_schema(original, definitions)
    if cleaned.get("type") != "object":
        raise ValueError("Tool parameters must be an object schema")
    return cleaned
