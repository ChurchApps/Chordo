// Custom lightweight polyfills for older browsers (iOS 15 / Safari 15 - 16.3)

// 1. ElementInternals stub for @material/web custom elements (iOS < 16.4)
if (typeof HTMLElement !== "undefined" && !HTMLElement.prototype.attachInternals) {
    HTMLElement.prototype.attachInternals = function () {
        const el = this
        return {
            role: null,
            get form() {
                return (el as Element).closest ? (el as Element).closest("form") : null
            },
            get labels() {
                if (!el.id) return []
                return (el.getRootNode?.() as Document | ShadowRoot | undefined)?.querySelectorAll?.(`label[for="${el.id}"]`) ?? []
            },
            setFormValue() {},
            setValidity() {},
            checkValidity() {
                return true
            },
            reportValidity() {
                return true
            },
            validity: {
                valid: true,
                badInput: false,
                customError: false,
                patternMismatch: false,
                rangeOverflow: false,
                rangeUnderflow: false,
                stepMismatch: false,
                tooLong: false,
                tooShort: false,
                typeMismatch: false,
                valueMissing: false
            },
            validationMessage: "",
            willValidate: false,
            states: new Set()
        } as unknown as ElementInternals
    }
}

// 2. Promise.withResolvers (iOS < 17.4)
if (typeof (Promise as any).withResolvers === "undefined") {
    ;(Promise as any).withResolvers = function <T>() {
        let resolve!: (value: T | PromiseLike<T>) => void
        let reject!: (reason?: any) => void
        const promise = new Promise<T>((res, rej) => {
            resolve = res
            reject = rej
        })
        return { promise, resolve, reject }
    }
}

// 3. AbortSignal.timeout (iOS < 16)
if (typeof AbortSignal !== "undefined" && typeof (AbortSignal as any).timeout !== "function") {
    ;(AbortSignal as any).timeout = function (ms: number): AbortSignal {
        const controller = new AbortController()
        setTimeout(() => {
            const err = typeof DOMException !== "undefined" ? new DOMException("The operation timed out.", "TimeoutError") : new Error("The operation timed out.")
            controller.abort(err)
        }, ms)
        return controller.signal
    }
}

// 4. Object.hasOwn (iOS < 15.4)
if (typeof (Object as any).hasOwn !== "function") {
    ;(Object as any).hasOwn = function (obj: object, prop: PropertyKey): boolean {
        return Object.prototype.hasOwnProperty.call(obj, prop)
    }
}

// 5. Array.prototype.at (iOS < 15.4)
if (typeof Array.prototype.at !== "function") {
    Array.prototype.at = function (index: number) {
        const len = this.length
        const n = Math.trunc(index) || 0
        const k = n >= 0 ? n : len + n
        if (k < 0 || k >= len) return undefined
        return this[k]
    }
}

// 6. Promise.allSettled (iOS < 13)
if (typeof Promise.allSettled !== "function") {
    Promise.allSettled = function (promises: Iterable<unknown>) {
        return Promise.all(
            Array.from(promises, (p) =>
                Promise.resolve(p).then(
                    (value) => ({ status: "fulfilled" as const, value }),
                    (reason) => ({ status: "rejected" as const, reason })
                )
            )
        ) as any
    }
}

// 7. String.prototype.replaceAll (iOS < 13.1)
if (typeof (String.prototype as any).replaceAll !== "function") {
    ;(String.prototype as any).replaceAll = function (search: string | RegExp, replacement: string | ((substring: string, ...args: any[]) => string)) {
        if (search instanceof RegExp) {
            if (!search.global) {
                throw new TypeError("String.prototype.replaceAll called with a non-global RegExp argument")
            }
            return this.replace(search, replacement as any)
        }
        return this.split(search).join(typeof replacement === "function" ? replacement(search) : replacement)
    }
}

// 8. globalThis (iOS < 12.2)
if (typeof globalThis === "undefined") {
    ;(window as any).globalThis = window
}
