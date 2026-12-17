/**
 * What the API accepts. The forms apply the same rules first, in src/lib/schemas.ts.
 *
 * <p>In these records, an {@code Optional} field has three states, because a PATCH needs them:
 *
 * <ul>
 *   <li>{@code null}: the field is absent from the JSON, so nothing changes;
 *   <li>{@code Optional.empty()}: the JSON contains {@code null} or {@code ""}, so the value is erased;
 *   <li>{@code Optional.of(value)}: the new value.
 * </ul>
 */
package com.pfetracker.dto.request;
