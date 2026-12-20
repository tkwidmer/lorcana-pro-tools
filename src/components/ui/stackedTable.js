// Phone layout for a wide list table: below `sm` the header row goes and each
// row becomes a wrapping card, its STACK_MAIN cell on a line of its own.
// Desktop keeps the table. Cells with a bare number carry an `sm:hidden` label.
export const STACK_TABLE = 'max-sm:block max-sm:[&>tbody]:block max-sm:[&>thead]:hidden'
export const STACK_ROW = 'max-sm:[&>td]:p-0 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-0.5 max-sm:py-2'
export const STACK_MAIN = 'max-sm:w-full max-sm:order-first'
