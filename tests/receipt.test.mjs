import test from "node:test"
import assert from "node:assert/strict"
import { documentColumns } from "../lib/receipt.ts"

test("la factura y el Yape guardan su número donde corresponde", () => {
    assert.deepEqual(documentColumns({ receiptType: "FACTURA", receiptNumber: "F001-23", supplier: "ACME" }), {
        document_type: "INVOICE",
        document_number: "F001-23",
        supplier: "ACME",
    })
    assert.deepEqual(documentColumns({ walletApp: "YAPE", operationNumber: "0482913" }), {
        document_type: null,
        document_number: "0482913",
    })
    assert.deepEqual(documentColumns({ mode: "DEFAULT" }), {})
})
