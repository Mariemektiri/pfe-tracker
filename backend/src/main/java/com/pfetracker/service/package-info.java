/**
 * Business rules.
 *
 * <p><b>Ownership (IDOR protection).</b> Every method about a user's data receives {@code userId}, read
 * from the token by the controller, and loads the object with a query that contains it. If the object
 * belongs to someone else, the query finds nothing and the method throws "not found": the caller cannot
 * even learn that the object exists. Never load an object by its id alone.
 */
package com.pfetracker.service;
