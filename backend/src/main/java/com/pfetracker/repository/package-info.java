/**
 * Database access. Two rules:
 *
 * <ul>
 *   <li>Every method that reads or changes a user's data takes {@code userId} and filters by it. An
 *       object of another user is therefore "not found".
 *   <li>The interfaces extend {@code Repository}, not {@code JpaRepository}: the ready-made
 *       {@code findById(id)} and {@code findAll()}, which ignore the owner, do not exist here.
 * </ul>
 */
package com.pfetracker.repository;
