/* eslint-disable */

export function EnabledOnly() {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;
    descriptor.value = async function (...args: any[]) {
      if (!this.isEnabled) {
        // Если сервис выключен, ничего не делаем
        return;
      }
      return originalMethod.apply(this, args);
    };
  };
}
