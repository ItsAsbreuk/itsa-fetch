/* global describe, it */

"use strict";

// Unlike the other suites in this folder, this one makes NO network calls: it injects a
// fake XMLHttpRequest into helpers/io-base so the readyState/status transitions can be
// driven directly. That is the only way to exercise a dead connection deterministically.

require("itsa-jsext");

var chai = require("chai"),
    expect = chai.expect,
    ioBase = require("../helpers/io-base");

// Minimal XMLHttpRequest stand-in. `drive` is called from send() and decides how the
// request "completes".
var fakeXHRClass = function(drive) {
    return function FakeXHR() {
        var xhr = this;
        xhr.readyState = 0;
        xhr.status = 0;
        xhr.statusText = "";
        xhr.responseText = "";
        // io-base feature-detects XHR2 with `"withCredentials" in testxhr`
        xhr.withCredentials = false;
        xhr.open = function() {};
        xhr.setRequestHeader = function() {};
        xhr.getAllResponseHeaders = function() {
            return "";
        };
        xhr.abort = function() {};
        xhr.send = function() {
            drive(xhr);
        };
    };
};

describe("dead connection", function() {

    it("rejects the promise when the request completes with status 0", function() {
        // readyState 4 with status 0 is a dead connection: the transport finished but no
        // response arrived (worker killed mid-request, connection reset, DNS/TLS failure).
        var IO = ioBase(fakeXHRClass(function(xhr) {
            setTimeout(function() {
                xhr.readyState = 4;
                xhr.status = 0;
                xhr.onreadystatechange();
            }, 0);
        }));

        return IO.request({url: "http://dead.invalid/"}).then(
            function() {
                throw new Error("promise fulfilled, but the connection was dead");
            },
            function(reason) {
                // Must NOT be "Request aborted": that reason is reserved for a deliberate
                // promise.abort() by the caller, and consumers need to tell the two apart.
                expect(reason).to.equal("XHR Error");
            }
        );
    });

    it("still rejects with the aborted reason when the caller aborts deliberately", function() {
        // Guards the distinction the fix depends on: a caller-initiated abort keeps its own
        // reason, so a consumer can treat "I cancelled this" differently from "it died".
        var IO = ioBase(fakeXHRClass(function() {
            // never completes; the test aborts it instead
        }));

        var promise = IO.request({url: "http://slow.invalid/"});
        promise.abort();

        return promise.then(
            function() {
                throw new Error("promise fulfilled, but it was aborted");
            },
            function(reason) {
                expect(reason).to.equal("Request aborted");
            }
        );
    });

    it("still fulfills a successful request", function() {
        // Proves the fix does not hijack the happy path.
        var IO = ioBase(fakeXHRClass(function(xhr) {
            setTimeout(function() {
                xhr.readyState = 4;
                xhr.status = 200;
                xhr.responseText = "ok";
                xhr.onreadystatechange();
            }, 0);
        }));

        return IO.request({url: "http://alive.invalid/"}).then(function(xhr) {
            expect(xhr.status).to.equal(200);
        });
    });

    it("still rejects a real HTTP error status", function() {
        // Proves the status-0 branch is not swallowing other failures.
        var IO = ioBase(fakeXHRClass(function(xhr) {
            setTimeout(function() {
                xhr.readyState = 4;
                xhr.status = 500;
                xhr.statusText = "Internal Server Error";
                xhr.onreadystatechange();
            }, 0);
        }));

        return IO.request({url: "http://broken.invalid/"}).then(
            function() {
                throw new Error("promise fulfilled on a 500");
            },
            function(reason) {
                expect(reason).to.equal("Internal Server Error");
            }
        );
    });
});
