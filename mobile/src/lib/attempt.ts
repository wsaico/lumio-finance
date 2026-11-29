/**
 * Espera una operación sin dejar el error suelto: los hooks ya avisan al
 * usuario, aquí solo se informa si salió bien para no cerrar el formulario.
 */
export function attempt(operation: Promise<unknown>): Promise<boolean> {
  return operation.then(
    () => true,
    () => false
  );
}
