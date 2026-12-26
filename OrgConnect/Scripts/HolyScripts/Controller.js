app.controller("OrgConnectController", function ($scope, OrgConnectService, $timeout, $q) {

    $scope.userarray = [];
    $scope.memberTableReady = false;
    $scope.committeeFilter = "";
    $scope.statusFilter = "";
    $scope.adminMode = false;
    $scope.accountActive = 1;
    $scope.membershipStatusID = 0;
    $scope.isEditing = false;
    $scope.editingIndex = -1;


    // Navigation
    var pageNames = {
        Index: "Home", AboutPage: "About", AnnouncementsPage: "Announcements", ContactPage: "Contact",
        LoginPage: "Login", RegistrationPage: "Member Registration",
        Dashboard: "Admin Dashboard", Members: "Member Management",
        CMS: "Website Content", Profile: "My Profile"
    };
    var cmsNames = {
        pages: "Website Content", committees: "Committees & Positions",
        announcements: "Announcements", settings: "Organization Settings",
        logs: "Activity Logs"
    };

    $scope.currentPage = "LoginPage";
    $scope.currentTab = "pages";
    $scope.currentYear = new Date().getFullYear();
    $scope.layoutData = {};
    $scope.layoutReady = false;

    $scope.navigateFunc = function (page, tab) {
        if (!Object.prototype.hasOwnProperty.call(pageNames, page)) return;
        var url = "/Main/" + page;
        if (page === "CMS" && Object.prototype.hasOwnProperty.call(cmsNames, tab)) {
            url += "?tab=" + tab;
        }
        window.location.href = url;
    };

    $scope.isCurrentPageFunc = function (page, tab) {
        return $scope.currentPage === page && (!tab || $scope.currentTab === tab);
    };

    $scope.isAdminLayoutFunc = function () {
        return ["Dashboard", "Members", "CMS"].indexOf($scope.currentPage) !== -1 ||
            ($scope.currentPage === "Profile" && $scope.layoutData.IsAdmin === true);
    };

    $scope.loadLayoutFunc = function () {
        var pageMarker = document.querySelector("[data-org-page]");
        var pageName = pageMarker ? pageMarker.getAttribute("data-org-page") : "";
        if (Object.prototype.hasOwnProperty.call(pageNames, pageName)) {
            $scope.currentPage = pageName;
        } else {
            var path = (window.location.pathname || "").split("/").filter(Boolean);
            var action = path.length > 1 ? path[path.length - 1].toLowerCase() : "loginpage";
            $scope.currentPage = "LoginPage";
            angular.forEach(Object.keys(pageNames), function (page) {
                if (page.toLowerCase() === action) $scope.currentPage = page;
            });
        }
        var tab = new URLSearchParams(window.location.search || "").get("tab");
        $scope.currentTab = Object.prototype.hasOwnProperty.call(cmsNames, tab) ? tab : "pages";
        $scope.pageTitle = $scope.currentPage === "CMS" ? cmsNames[$scope.currentTab] : pageNames[$scope.currentPage];
        document.title = $scope.pageTitle + " - OrgConnect";

        $scope.layoutError = "";
        var getData = OrgConnectService.GetLayoutDataFunc();
        getData.then(function (returnedData) {
            var data = returnedData.data;
            if (!data || typeof data.IsLoggedIn !== "boolean" || typeof data.IsAdmin !== "boolean") {
                $scope.layoutError = "Could not load navigation details.";
                return;
            }
            $scope.layoutData = data;
            $scope.layoutReady = true;
        }, function () {
            $scope.layoutError = "Could not load navigation details.";
        });
    };

    $scope.scrollToSectionFunc = function (id) {
        var section = document.getElementById(id);
        if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    $scope.logoutFunc = function () {
        if ($scope.logoutSaving) return;
        $scope.logoutSaving = true;
        var logout = OrgConnectService.LogoutFunc();
        logout.then(function (returnedData) {
            if (returnedData.data && returnedData.data.Redirect) {
                window.location.href = returnedData.data.Redirect;
            } else {
                $scope.logoutSaving = false;
                $scope.SweetAlertError("Could not sign out.");
            }
        }, function (error) {
            $scope.logoutSaving = false;
            $scope.SweetAlertError(error.data && error.data.Message || "Could not sign out.");
        });
    };

    // Each column menu uses DataTables itself, so filtering and paging stay in sync.
    // Named fixed searches are separate from the existing committee/status dropdowns.
    function addColumnFilters(table, dataTable) {
        var container = dataTable.table().container();
        var tableRow = container.querySelector(".dt-layout-table");
        if (!tableRow || container.querySelector(".org-column-panel")) return;

        var panel = document.createElement("div");
        panel.className = "org-column-panel";
        panel.hidden = true;
        var heading = document.createElement("strong");
        var select = document.createElement("select");
        select.className = "browser-default";
        select.setAttribute("aria-label", "Filter column values");
        panel.appendChild(heading);
        panel.appendChild(select);

        function control(text, action) {
            var button = document.createElement("button");
            button.type = "button";
            button.className = "org-column-control";
            button.textContent = text;
            button.addEventListener("click", action);
            panel.appendChild(button);
            return button;
        }

        var active = -1;
        var menus = [];
        function closePanel() {
            panel.hidden = true;
            if (active !== -1) menus[active].setAttribute("aria-expanded", "false");
        }
        function updateMenu(index) {
            var filter = dataTable.column(index).search.fixed("orgColumn");
            menus[index].classList.toggle("is-filtered", !!filter);
            menus[index].setAttribute("aria-pressed", filter ? "true" : "false");
        }

        control("Ascending ↑", function () {
            if (active !== -1) dataTable.order([[active, "asc"]]).draw();
        });
        control("Descending ↓", function () {
            if (active !== -1) dataTable.order([[active, "desc"]]).draw();
        });
        control("Clear column filters", function () {
            menus.forEach(function (menu, index) {
                dataTable.column(index).search.fixed("orgColumn", null);
                updateMenu(index);
            });
            select.value = "";
            dataTable.draw();
        });
        control("Close", function () {
            closePanel();
            if (active !== -1) menus[active].focus();
        });
        tableRow.parentNode.insertBefore(panel, tableRow);

        select.addEventListener("change", function () {
            if (active === -1) return;
            dataTable.column(active).search.fixed("orgColumn", select.value || null, { exact: true });
            updateMenu(active);
            dataTable.draw();
        });

        function openPanel(index, title) {
            if (!panel.hidden && active === index) {
                closePanel();
                return;
            }
            closePanel();
            active = index;
            heading.textContent = title;
            select.setAttribute("aria-label", "Filter " + title);
            select.innerHTML = "";
            select.add(new Option("All values", ""));
            var values = [];
            dataTable.column(index, { search: "none" }).render("filter").toArray().forEach(function (value) {
                var text = value == null ? "" : String(value);
                if (text.indexOf("&") !== -1) {
                    text = new DOMParser().parseFromString(text, "text/html").body.textContent;
                }
                text = text.replace(/[\r\n\u2028]/g, "");
                if (text.trim() && values.indexOf(text) === -1) values.push(text);
            });
            values.sort(function (a, b) { return a.trim().localeCompare(b.trim(), undefined, { numeric: true }); });
            values.forEach(function (value) { select.add(new Option(value.trim(), value)); });
            select.value = dataTable.column(index).search.fixed("orgColumn") || "";
            panel.hidden = false;
            menus[index].setAttribute("aria-expanded", "true");
            select.focus();
        }
        angular.forEach(table.tHead.rows[0].cells, function (header, index) {
            // The final CRUD action column is intentionally not searchable or sortable.
            if (table.classList.contains("has-actions") && index === table.tHead.rows[0].cells.length - 1) return;
            var title = dataTable.column(index).title().trim();
            var menu = document.createElement("button");
            menu.type = "button";
            menu.className = "org-column-menu";
            menu.title = "Filter or sort " + title;
            menu.setAttribute("aria-label", menu.title);
            menu.setAttribute("aria-expanded", "false");
            menu.setAttribute("aria-pressed", "false");
            menu.addEventListener("click", function (event) {
                event.stopPropagation();
                openPanel(index, title);
            });
            menu.addEventListener("keypress", function (event) { event.stopPropagation(); });
            menu.addEventListener("keydown", function (event) { event.stopPropagation(); });
            (header.querySelector(".dt-column-header") || header).appendChild(menu);
            menus[index] = menu;
        });
        panel.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
                closePanel();
                if (active !== -1) menus[active].focus();
            }
        });
    }

    function destroyTables() {
        if (typeof DataTable === "undefined") return;
        angular.forEach(document.querySelectorAll("table.org-datatable"), function (table) {
            if (DataTable.isDataTable(table)) {
                angular.forEach(table.querySelectorAll(".org-column-menu"), function (menu) { menu.remove(); });
                new DataTable(table, { retrieve: true }).destroy();
            }
        });
    }

    function initTables() {
        $timeout(function () {
            if (typeof DataTable === "undefined") return;
            angular.forEach(document.querySelectorAll("table.org-datatable"), function (table) {
                if (!$(table).is(":visible")) return;
                if (DataTable.isDataTable(table)) {
                    new DataTable(table, { retrieve: true }).columns.adjust();
                    return;
                }
                var options = {
                    pageLength: 10, lengthMenu: [10, 25, 50, 100], order: [],
                    ordering: true, searching: true,
                    columnDefs: [{ targets: "_all", orderSequence: ["asc", "desc"] }],
                    layout: {
                        topStart: "search", topEnd: "pageLength",
                        bottomStart: "info", bottomEnd: "paging"
                    },
                    language: {
                        search: "Search:",
                        searchPlaceholder: "Search records",
                        lengthMenu: "_MENU_ per page",
                        emptyTable: "No records available.",
                        zeroRecords: "No matching records found."
                    }
                };
                if (table.classList.contains("has-actions")) {
                    options.columnDefs.unshift({ targets: -1, orderable: false, searchable: false });
                }
                var dataTable = new DataTable(table, options);
                addColumnFilters(table, dataTable);
                if (table.id === "memberTable") $scope.filterMembersFunc();
                if (table.id === "announcementTable") $scope.filterAnnouncementsFunc();
                if (table.id === "committeeTable") $scope.filterCMSStatusFunc("committees");
                if (table.id === "positionTable") $scope.filterCMSStatusFunc("positions");
                if (table.id === "assignmentTable") $scope.filterCMSStatusFunc("assignments");
            });
        });
    }
    $scope.statusClassFunc = function (status) {
        return status === "Active" || status === "Published" ? "good-status" :
            status === "Draft" || status === "Pending" ? "waiting-status" : "other-status";
    };
    $scope.memberCommitteeOptionsFunc = function () {
        var committees = ($scope.committeeList || []).slice();
        angular.forEach($scope.userarray, function (member) {
            if (member.Committee && committees.indexOf(member.Committee) === -1) {
                committees.push(member.Committee);
            }
        });
        return committees;
    };

    // Dropdown filters use the actual text stored in each table column.
    $scope.filterMembersFunc = function () {
        var table = document.getElementById("memberTable");
        if (!table || typeof DataTable === "undefined" || !DataTable.isDataTable(table)) return;
        var dataTable = new DataTable(table, { retrieve: true });
        dataTable.column(2).search($scope.committeeFilter || "", { exact: true });
        dataTable.column(4).search($scope.statusFilter || "", { exact: true }).draw();
    };
    $scope.filterAnnouncementsFunc = function () {
        var table = document.getElementById("announcementTable");
        if (!table || typeof DataTable === "undefined" || !DataTable.isDataTable(table)) return;
        new DataTable(table, { retrieve: true }).column(2)
            .search($scope.announcementFilter.status || "", { exact: true }).draw();
    };

    $scope.filterCMSStatusFunc = function (tab) {
        var tables = {
            committees: { id: "committeeTable", column: 2 },
            positions: { id: "positionTable", column: 2 },
            assignments: { id: "assignmentTable", column: 3 }
        };
        var selected = tables[tab];
        if (!selected) return;
        var table = document.getElementById(selected.id);
        if (!table || typeof DataTable === "undefined" || !DataTable.isDataTable(table)) return;
        new DataTable(table, { retrieve: true }).column(selected.column)
            .search($scope.cmsFilters[tab] || "", { exact: true }).draw();
    };

    // Load data

    $scope.loadRegistrationDataFunc = function () {
        $scope.optionsLoading = true;
        $scope.committeeList = [];
        $scope.positionList = [];
        $scope.registrationOptions = [];

        var getData = OrgConnectService.GetRegistrationDataFunc($scope.adminMode);
        getData.then(function (returnedData) {
            $scope.optionsLoading = false;
            if (!angular.isArray(returnedData.data)) {
                $scope.SweetAlertError(returnedData.data && returnedData.data.Message);
                return;
            }
            $scope.registrationOptions = returnedData.data;
            angular.forEach($scope.registrationOptions, function (item) {
                if ($scope.committeeList.indexOf(item.Committee) === -1) {
                    $scope.committeeList.push(item.Committee);
                }
            });
        }, function () {
            $scope.optionsLoading = false;
            $scope.SweetAlertError("Could not load committees and roles. Please retry.");
        });
    };

    function replaceMemberRows(rows) {
        destroyTables();
        $scope.memberTableReady = false;
        $scope.committeeFilter = "";
        $scope.statusFilter = "";
        $timeout(function () {
            $scope.userarray = rows;
            $scope.memberTableReady = true;
            initTables();
        });
    }

    $scope.loadMembersFunc = function () {
        if ($scope.isSaving || $scope.isDeleting) {
            return;
        }
        var getData = OrgConnectService.GetMembersFunc();
        getData.then(function (returnedData) {
            if (!angular.isArray(returnedData.data)) {
                $scope.SweetAlertError(returnedData.data && returnedData.data.Message);
                return;
            }
            replaceMemberRows(returnedData.data);
            $scope.clearRegistrationFunc();
        }, function () {
            $scope.SweetAlertError("Could not load members.");
        });
    };

    // Unicode letters allow names such as Muñoz and José.
    $scope.namePattern = /^[\p{L}\p{M} .'-]+$/u;

    $scope.emailPattern = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

    $scope.passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/;

    $scope.validatePasswordMatch = function (registrationForm) {
        if (!registrationForm || !registrationForm.confirmPassword) {
            return;
        }

        var passwordsMatch = !$scope.confirmPassword || $scope.password === $scope.confirmPassword;
        registrationForm.confirmPassword.$setValidity("passwordMatch", passwordsMatch);
    };

    // Validation

    $scope.isDuplicateMemberID = function () {
        var enteredID = ($scope.memberID || "").toLowerCase();

        return $scope.userarray.some(function (user, index) {
            return index !== $scope.editingIndex && user.MemberID.toLowerCase() === enteredID;
        });
    };

    $scope.isDuplicateUsername = function () {
        var enteredUsername = ($scope.username || "").toLowerCase();

        return $scope.userarray.some(function (user, index) {
            return index !== $scope.editingIndex && (user.Username || "").toLowerCase() === enteredUsername;
        });
    };

    $scope.isDuplicateEmail = function () {
        var enteredEmail = ($scope.email || "").trim().toLowerCase();

        return $scope.userarray.some(function (user, index) {
            return index !== $scope.editingIndex && (user.Email || "").trim().toLowerCase() === enteredEmail;
        });
    };

    $scope.isDuplicateContactNumber = function () {
        var enteredNumber = $scope.contactNumber || "";

        return $scope.userarray.some(function (user, index) {
            return index !== $scope.editingIndex && user.ContactNumber === enteredNumber;
        });
    };

    // Contact number
    $scope.numbersOnlyFunc = function () {
        $scope.contactNumber = ($scope.contactNumber || "")
            .replace(/[^0-9]/g, "")
            .slice(0, 11);
    };

    $scope.committeeChangedFunc = function () {
        $scope.position = "";
        $scope.positionList = [];
        angular.forEach($scope.registrationOptions, function (item) {
            if (item.Committee === $scope.committee && $scope.positionList.indexOf(item.Position) === -1) {
                $scope.positionList.push(item.Position);
            }
        });
    };

    // Save member

    $scope.formIsValid = function (registrationForm) {
        return !registrationForm.$invalid &&
            !$scope.isDuplicateMemberID() &&
            !$scope.isDuplicateUsername() &&
            !$scope.isDuplicateEmail() &&
            !$scope.isDuplicateContactNumber();
    };

    $scope.registrationFunc = function (registrationForm) {
        $scope.registrationSubmitted = true;
        // Registration validation messages
        if (registrationForm.firstName.$error.required) {
            $scope.SweetAlertError("First name is required.");
            return;
        }

        if (registrationForm.firstName.$error.minlength || registrationForm.firstName.$error.maxlength) {
            $scope.SweetAlertError("First name must contain 2–50 characters.");
            return;
        }

        if (registrationForm.firstName.$error.pattern) {
            $scope.SweetAlertError("Use letters, spaces, apostrophes, periods, and hyphens only.");
            return;
        }

        if (registrationForm.middleName.$error.pattern || registrationForm.middleName.$error.maxlength) {
            $scope.SweetAlertError("Middle name may contain up to 50 characters: letters, spaces, apostrophes, periods, and hyphens only.");
            return;
        }

        if (registrationForm.lastName.$error.required) {
            $scope.SweetAlertError("Last name is required.");
            return;
        }

        if (registrationForm.lastName.$error.minlength || registrationForm.lastName.$error.maxlength) {
            $scope.SweetAlertError("Last name must contain 2–50 characters.");
            return;
        }

        if (registrationForm.lastName.$error.pattern) {
            $scope.SweetAlertError("Use letters, spaces, apostrophes, periods, and hyphens only.");
            return;
        }

        if (registrationForm.memberID.$error.required) {
            $scope.SweetAlertError("Member ID is required.");
            return;
        }

        if (registrationForm.memberID.$error.pattern) {
            $scope.SweetAlertError("Use the format ORG-0001.");
            return;
        }

        if ($scope.memberID && registrationForm.memberID.$valid && $scope.isDuplicateMemberID()) {
            $scope.SweetAlertError("Member ID already exists.");
            return;
        }

        if (registrationForm.username.$error.required) {
            $scope.SweetAlertError("Username is required.");
            return;
        }

        if (registrationForm.username.$error.minlength || registrationForm.username.$error.maxlength) {
            $scope.SweetAlertError("Username must contain 4–20 characters.");
            return;
        }

        if (registrationForm.username.$error.pattern) {
            $scope.SweetAlertError("Use letters, numbers, periods, underscores, or hyphens only.");
            return;
        }

        if ($scope.username && registrationForm.username.$valid && $scope.isDuplicateUsername()) {
            $scope.SweetAlertError("Username already exists.");
            return;
        }

        if (registrationForm.email.$error.required) {
            $scope.SweetAlertError("Email address is required.");
            return;
        }

        if (!registrationForm.email.$error.required && (registrationForm.email.$error.email || registrationForm.email.$error.pattern)) {
            $scope.SweetAlertError("Enter a complete email address, such as name@example.com.");
            return;
        }

        if ($scope.email && registrationForm.email.$valid && $scope.isDuplicateEmail()) {
            $scope.SweetAlertError("Email address already exists.");
            return;
        }

        if (registrationForm.contactNumber.$error.required) {
            $scope.SweetAlertError("Contact number is required.");
            return;
        }

        if (registrationForm.contactNumber.$error.pattern) {
            $scope.SweetAlertError("Enter an 11-digit Philippine mobile number.");
            return;
        }

        if ($scope.contactNumber && registrationForm.contactNumber.$valid && $scope.isDuplicateContactNumber()) {
            $scope.SweetAlertError("Contact number already exists.");
            return;
        }

        if (!$scope.isEditing && registrationForm.password.$error.required) {
            $scope.SweetAlertError("Password is required.");
            return;
        }

        if (!registrationForm.password.$error.required && (registrationForm.password.$error.minlength || registrationForm.password.$error.maxlength)) {
            $scope.SweetAlertError("Password must contain 8–32 characters.");
            return;
        }

        if (!registrationForm.password.$error.required && !registrationForm.password.$error.minlength && !registrationForm.password.$error.maxlength && registrationForm.password.$error.pattern) {
            $scope.SweetAlertError("Include uppercase, lowercase, number, and special character.");
            return;
        }

        if ((!$scope.isEditing || $scope.password) && registrationForm.confirmPassword.$error.required) {
            $scope.SweetAlertError("Please confirm the password.");
            return;
        }

        if (!registrationForm.confirmPassword.$error.required && registrationForm.confirmPassword.$error.passwordMatch) {
            $scope.SweetAlertError("Passwords do not match.");
            return;
        }

        if (registrationForm.committee.$error.required) {
            $scope.SweetAlertError("Group or committee is required.");
            return;
        }

        if (registrationForm.position.$error.required) {
            $scope.SweetAlertError("Role is required.");
            return;
        }

        if ($scope.adminMode && $scope.isEditing && !$scope.membershipStatusID) {
            $scope.SweetAlertError("Select membership status.");
            return;
        }
        if (!$scope.formIsValid(registrationForm)) {
            $scope.SweetAlertError("Please check the registration details.");
            return;
        }

        if ($scope.isSaving || $scope.isDeleting) {
            return;
        }
        var isUpdating = $scope.isEditing;
        if (isUpdating && !$scope.userarray[$scope.editingIndex]) {
            return;
        }

        $scope.isSaving = true;
        var userData = {
            MemberID: $scope.memberID.toUpperCase(),
            FName: $scope.firstName,
            MName: ($scope.middleName || "").trim(),
            LName: $scope.lastName,
            Username: $scope.username,
            Email: $scope.email.trim().toLowerCase(),
            ContactNumber: $scope.contactNumber,
            Password: $scope.password,
            ConfirmPassword: $scope.confirmPassword,
            Committee: $scope.committee,
            Position: $scope.position,
            AdminMode: $scope.adminMode,
            MembershipStatusID: $scope.membershipStatusID,
            IsActive: $scope.accountActive
        };

        var postData;
        if (isUpdating) {
            userData.DatabaseID = $scope.userarray[$scope.editingIndex].DatabaseID;
            postData = OrgConnectService.UpdateMemberFunc(userData);
        } else {
            postData = OrgConnectService.CreateMemberFunc(userData);
        }

        postData.then(function (returnedData) {
            $scope.isSaving = false;
            if (!$scope.adminMode && returnedData.data.Success) {
                $scope.clearRegistrationFunc(registrationForm);
                Swal.fire({
                    title: "Registration completed",
                    text: "Your account is ready. You can now sign in.",
                    icon: "success",
                    confirmButtonText: "Go to Login",
                    confirmButtonColor: "#0a4caf"
                }).then(function (result) {
                    if (result.isConfirmed) $scope.navigateFunc("LoginPage");
                });
                return;
            }
            if (!angular.isArray(returnedData.data)) {
                $scope.SweetAlertError(returnedData.data && returnedData.data.Message);
                return;
            }
            replaceMemberRows(returnedData.data);
            $scope.clearRegistrationFunc(registrationForm);
            $scope.memberEditorOpen = false;
            $scope.SweetAlertSuccess(isUpdating ? "Member updated." : "Member registered.");
        }, function (error) {
            $scope.isSaving = false;
            $scope.SweetAlertError(error.data && error.data.Message || "Could not save the member.");
        });
    };

    // Open the member editor only when adding or editing a record.
    $scope.memberEditorOpen = false;
    $scope.openMemberEditorFunc = function (form) {
        $scope.clearRegistrationFunc(form);
        $scope.memberEditorOpen = true;
        scrollToEditor("registrationEditor");
    };
    $scope.closeMemberEditorFunc = function (form) {
        $scope.clearRegistrationFunc(form);
        $scope.memberEditorOpen = false;
    };
    function scrollToEditor(id) {
        $timeout(function () {
            var editor = document.getElementById(id);
            if (editor) editor.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    }

    // Edit member
    $scope.editFunc = function (userindex, registrationForm) {
        if ($scope.isSaving || $scope.isDeleting || !$scope.userarray[userindex]) {
            return;
        }
        var user = $scope.userarray[userindex];
        $scope.isEditing = true;
        $scope.memberEditorOpen = true;
        scrollToEditor("registrationEditor");
        $scope.editingIndex = userindex;
        $scope.registrationSubmitted = false;

        $scope.membershipStatusID = user.MembershipStatusID;
        $scope.accountActive = user.IsActive;
        $scope.memberID = user.MemberID;
        $scope.firstName = user.FName;
        $scope.middleName = user.MName || "";
        $scope.lastName = user.LName;
        $scope.username = user.Username;
        $scope.email = user.Email;
        $scope.contactNumber = user.ContactNumber;
        $scope.password = "";
        $scope.confirmPassword = "";
        $scope.showPassword = false;
        $scope.showConfirmPassword = false;
        $scope.committee = user.Committee;
        $scope.committeeChangedFunc();
        $scope.position = $scope.positionList.indexOf(user.Position) >= 0 ? user.Position : "";
        $scope.validatePasswordMatch(registrationForm);
        if (registrationForm) {
            registrationForm.$setPristine();
            registrationForm.$setUntouched();
        }
        setTimeout(function () {
            if (window.M && window.M.updateTextFields) {
                window.M.updateTextFields();
            }
        }, 0);
    };

    function confirmDelete(name) {
        return Swal.fire({
            title: "Delete this " + name + "?",
            showCancelButton: true,
            confirmButtonText: "Delete",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#a72b3d",
            focusCancel: true
        });
    }

    $scope.deleteFunc = function (userindex) {
        if ($scope.isSaving || $scope.isDeleting) return;
        var user = $scope.userarray[userindex];
        if (!user) return;

        confirmDelete("member").then(function (result) {
            if (!result.isConfirmed || $scope.isSaving || $scope.isDeleting) return;
            $scope.isDeleting = true;
            OrgConnectService.RemoveMemberFunc(user.DatabaseID).then(function (returnedData) {
                $scope.isDeleting = false;
                if (!angular.isArray(returnedData.data)) {
                    $scope.SweetAlertError(returnedData.data && returnedData.data.Message);
                    return;
                }
                replaceMemberRows(returnedData.data);
                $scope.clearRegistrationFunc();
                $scope.memberEditorOpen = false;
                $scope.SweetAlertSuccess("Member deleted.");
            }, function (error) {
                $scope.isDeleting = false;
                $scope.SweetAlertError(error.data && error.data.Message || "Could not delete the member.");
            });
            $scope.$applyAsync();
        });
    };

    // Clear form

    $scope.clearRegistrationFunc = function (registrationForm) {
        $scope.isEditing = false;
        $scope.editingIndex = -1;

        $scope.membershipStatusID = 0;
        $scope.accountActive = 1;
        $scope.memberID = "";
        $scope.firstName = "";
        $scope.middleName = "";
        $scope.lastName = "";
        $scope.username = "";
        $scope.email = "";
        $scope.contactNumber = "";
        $scope.password = "";
        $scope.confirmPassword = "";
        $scope.showPassword = false;
        $scope.showConfirmPassword = false;
        $scope.committee = "";
        $scope.position = "";
        $scope.positionList = [];

        $scope.registrationSubmitted = false;

        if (registrationForm) {
            $scope.validatePasswordMatch(registrationForm);
            registrationForm.$setPristine();
            registrationForm.$setUntouched();
        }

        setTimeout(function () {
            if (window.M && window.M.updateTextFields) {
                window.M.updateTextFields();
            }
        }, 0);
    };

    // Login

    $scope.loginFunc = function (loginForm) {
        $scope.loginSubmitted = true;
        $scope.loginError = "";

        if (loginForm.$invalid) {
            $scope.loginError = "Please enter a valid username and password.";
            return;
        }

        if ($scope.loginSaving) return;
        $scope.loginSaving = true;
        OrgConnectService.LoginFunc($scope.loginUsername, $scope.loginPassword).then(function (returnedData) {
            if (returnedData.data && returnedData.data.Redirect) {
                window.location.href = returnedData.data.Redirect;
            } else {
                $scope.loginSaving = false;
                $scope.loginError = "Login did not return a destination. Refresh and try again.";
            }
        }, function (error) {
            $scope.loginSaving = false;
            $scope.loginError = error.data && error.data.Message || "Login failed. Please try again.";
        });
    };

    $scope.clearLoginFunc = function (loginForm) {
        $scope.loginUsername = "";
        $scope.loginPassword = "";
        $scope.showLoginPassword = false;
        $scope.loginSubmitted = false;
        $scope.loginError = "";

        if (loginForm) {
            loginForm.$setPristine();
            loginForm.$setUntouched();
        }
    };

    $scope.registrationRedirectFunc = function () {
        $scope.navigateFunc("RegistrationPage");
    };

    $scope.SweetAlertError = function (message) {
        Swal.fire({
            title: "Error!",
            text: message || "The request could not be completed.",
            icon: "error",
            confirmButtonColor: "#0a4caf"
        });
    };

    $scope.SweetAlertSuccess = function (message) {
        Swal.fire({
            title: "Success!",
            text: message,
            icon: "success",
            confirmButtonColor: "#0a4caf"
        });
    };


    $scope.passwordRules = function (rule) {
        var password = $scope.password || "";
        if (rule === "length") return password.length >= 8 && password.length <= 32;
        if (rule === "upper") return /[A-Z]/.test(password);
        if (rule === "lower") return /[a-z]/.test(password);
        if (rule === "number") return /[0-9]/.test(password);
        if (rule === "special") return /[@$!%*?&]/.test(password);
        return false;
    };

    $scope.initMemberPageFunc = function (adminMode) {
        $scope.adminMode = adminMode;
        $scope.loadRegistrationDataFunc();
        if (adminMode) {
            $scope.loadMembersFunc();
            OrgConnectService.GetMembershipStatusesFunc().then(function (returnedData) {
                $scope.memberStatuses = returnedData.data;
            }, $scope.requestErrorFunc);
        }
    };

    $scope.announcementFilter = { status: "" };
    $scope.cmsFilters = { committees: "", positions: "", assignments: "" };
    $scope.cmsTablesReady = false;
    // Keep the server's HH:mm strings; the time inputs use local Date values.
    $scope.settingsTime = {};
    $scope.toTimeInputFunc = function (value) {
        if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value || "")) return null;
        var parts = value.split(":");
        return new Date(2000, 0, 1, Number(parts[0]), Number(parts[1]), 0);
    };
    $scope.changeSettingsTimeFunc = function (field, value) {
        if (field !== "StartTime" && field !== "EndTime") return;
        $scope.settingsFormData[field] = value instanceof Date && !isNaN(value.getTime())
            ? ("0" + value.getHours()).slice(-2) + ":" + ("0" + value.getMinutes()).slice(-2)
            : "";
    };
    $scope.cmsTab = "pages";
    $scope.committeeTab = "committees";
    $scope.changeCommitteeTabFunc = function (tab) {
        $scope.committeeTab = tab;
        $scope.closeCMSEditorFunc();
        initTables();
    };
    $scope.pageKey = "home";
    $scope.changeCMSTabFunc = function (tab) {
        $scope.cmsTab = tab;
        initTables();
    };
    $scope.loadCMSFunc = function (tab) {
        if ($scope.cmsLoading) return;
        if (tab) $scope.cmsTab = tab;
        $scope.cmsLoading = true;
        $scope.cmsError = "";
        OrgConnectService.GetCMSDataFunc().then(function (returnedData) {
            if (!returnedData.data || !angular.isArray(returnedData.data.Pages)) {
                $scope.cmsLoading = false;
                $scope.cmsError = "Could not load CMS records.";
                return;
            }
            $scope.cmsEditor = "";
            destroyTables();
            $scope.cmsTablesReady = false;
            $scope.announcementFilter.status = "";
            $scope.cmsFilters = { committees: "", positions: "", assignments: "" };
            $timeout(function () {
                $scope.cms = returnedData.data;
                // Positions have no status field; use actual committee-position links.
                angular.forEach($scope.cms.Positions, function (position) {
                    position.assignmentStatus = $scope.cms.Assignments.some(function (assignment) {
                        return assignment.positionID === position.positionID;
                    }) ? "Assigned" : "Unassigned";
                });
                $scope.selectPageFunc();
                $scope.settingsFormData = angular.copy($scope.cms.Settings || { officeStartDay: 1, officeEndDay: 5, StartTime: "08:00", EndTime: "17:00" });
                $scope.settingsTime = {
                    start: $scope.toTimeInputFunc($scope.settingsFormData.StartTime),
                    end: $scope.toTimeInputFunc($scope.settingsFormData.EndTime)
                };
                $scope.newAnnouncementFunc();
                $scope.committeeFormData = { isActive: 1 };
                $scope.positionFormData = {};
                $scope.assignmentFormData = { isActive: 1, hasAdminAccess: 0 };
                $scope.cmsTablesReady = true;
                $scope.cmsLoading = false;
                initTables();
            });
        }, function (error) {
            $scope.cmsLoading = false;
            $scope.cmsError = error.data && error.data.Message || (error.status === -1 ? "CMS request timed out. Check the Visual Studio output and retry." : "Unable to load CMS data. Please retry.");
        });
    };
    $scope.requestErrorFunc = function (error) {
        $scope.cmsSaving = false;
        $scope.SweetAlertError(error.data && error.data.Message || "The request could not be completed.");
    };
    $scope.selectPageFunc = function () {
        var selected = ($scope.cms.Pages || []).find(function (page) { return page.pageKey === $scope.pageKey; });
        $scope.pageFormData = angular.copy(selected || { pageKey: $scope.pageKey });
    };
    $scope.resetWebsitePageFunc = function (form) {
        $scope.selectPageFunc();
        if (form) {
            form.$setPristine();
            form.$setUntouched();
        }
    };
    $scope.changeWebsitePageFunc = function (key, form) {
        if ((key !== "home" && key !== "about") || key === $scope.pageKey ||
            $scope.cmsSaving || $scope.cmsLoading || !$scope.cms) return;

        var saved = ($scope.cms.Pages || []).find(function (page) {
            return page.pageKey === $scope.pageKey;
        }) || {};
        var current = $scope.pageFormData || {};
        var changed = (current.pageTitle || "") !== (saved.pageTitle || "") ||
            (current.pageContent || "") !== (saved.pageContent || "");
        if (changed && !window.confirm("Discard unsaved changes to this page?")) return;

        $scope.pageKey = key;
        $scope.resetWebsitePageFunc(form);
    };
    $scope.newAnnouncementFunc = function () {
        var draft = $scope.cms.AnnouncementStatuses.find(function (item) { return item.statusName === "Draft"; });
        $scope.announcementFormData = { announcementStatusID: draft ? draft.announcementStatusID : 0 };
    };
    $scope.cmsEditor = "";
    $scope.closeCMSEditorFunc = function () {
        $scope.cmsEditor = "";
    };
    $scope.openCMSEditorFunc = function (name) {
        if (name === "announcementFormData") $scope.newAnnouncementFunc();
        if (name === "committeeFormData") $scope.committeeFormData = { isActive: 1 };
        if (name === "positionFormData") $scope.positionFormData = {};
        if (name === "assignmentFormData") $scope.assignmentFormData = { isActive: 1, hasAdminAccess: 0 };
        $scope.cmsEditor = name;
        scrollToEditor(name + "Editor");
    };
    $scope.editCMSFunc = function (name, item) {
        $scope[name] = angular.copy(item);
        $scope.cmsEditor = name;
        scrollToEditor(name + "Editor");
    };
    $scope.saveCMSFunc = function (name, data) {
        if ($scope.cmsSaving || $scope.cmsLoading) return;
        $scope.cmsSaving = true;
        OrgConnectService["Save" + name + "Func"](data).then(function () {
            $scope.cmsSaving = false;
            $scope.SweetAlertSuccess("Changes saved.");
            $scope.closeCMSEditorFunc();
            $scope.loadCMSFunc();
        }, $scope.requestErrorFunc);
    };
    $scope.deleteCMSFunc = function (type, id) {
        if ($scope.cmsSaving || $scope.cmsLoading || !id) return;
        confirmDelete(type).then(function (result) {
            if (!result.isConfirmed || $scope.cmsSaving || $scope.cmsLoading) return;
            $scope.cmsSaving = true;
            OrgConnectService.RemoveCMSRecordFunc(type, id).then(function () {
                $scope.cmsSaving = false;
                $scope.closeCMSEditorFunc();
                $scope.SweetAlertSuccess("Deleted.");
                $scope.loadCMSFunc();
            }, $scope.requestErrorFunc);
            $scope.$applyAsync();
        });
    };

    $scope.saveAnnouncementFunc = function () {
        var status = $scope.cms.AnnouncementStatuses.find(function (item) {
            return item.announcementStatusID === $scope.announcementFormData.announcementStatusID;
        });
        if (status && status.statusName === "Archived" && !window.confirm("Archive this announcement?")) return;
        $scope.saveCMSFunc("Announcement", $scope.announcementFormData);
    };
    $scope.saveCommitteeFunc = function () {
        if ($scope.committeeFormData.isActive === 0 && !window.confirm("Deactivate this committee?")) return;
        $scope.saveCMSFunc("Committee", $scope.committeeFormData);
    };
    $scope.saveAssignmentFunc = function () {
        if ($scope.assignmentFormData.isActive === 0 && !window.confirm("Deactivate this assignment?")) return;
        $scope.saveCMSFunc("Assignment", $scope.assignmentFormData);
    };

    $scope.dateOrderFunc = function (value) {
        if (!value) return 0;
        var match = /\/Date\((-?\d+)/.exec(value);
        return match ? Number(match[1]) : new Date(value).getTime();
    };
    $scope.dateText = function (value) {
        return value ? new Date($scope.dateOrderFunc(value)).toLocaleDateString("en-PH") : "—";
    };
    $scope.dateTimeText = function (value) {
        return value ? new Date($scope.dateOrderFunc(value)).toLocaleString("en-PH", {
            year: "numeric", month: "short", day: "numeric",
            hour: "numeric", minute: "2-digit", hour12: true
        }) : "—";
    };
    $scope.announcementSaveLabelFunc = function () {
        var selected = $scope.cms && $scope.announcementFormData && $scope.cms.AnnouncementStatuses.find(function (item) {
            return item.announcementStatusID === $scope.announcementFormData.announcementStatusID;
        });
        if ($scope.cmsSaving) return "Saving...";
        if (selected && selected.statusName === "Published") return "Publish announcement";
        if (selected && selected.statusName === "Archived") return "Archive announcement";
        return "Save draft";
    };

    $scope.dashboardYear = new Date().getFullYear();
    $scope.analyticsTab = "membership";
    $scope.recordTab = "members";
    $scope.dashboardTablesReady = false;
    $scope.chartTypes = [
        { value: "bar", label: "Bar chart" },
        { value: "line", label: "Line chart" },
        { value: "doughnut", label: "Doughnut chart" }
    ];
    $scope.chartSources = [
        { value: "committee", label: "Members by committee", tab: "membership" },
        { value: "activeCommittee", label: "Active members by committee", tab: "membership" },
        { value: "registration", label: "Monthly registrations", tab: "registrations" },
        { value: "membership", label: "Membership status", tab: "registrations" },
        { value: "position", label: "Members by position", tab: "organization" },
        { value: "announcement", label: "Announcement status", tab: "organization" }
    ];
    $scope.visibleCharts = [];
    $scope.chartEditorOpen = false;
    $scope.chartSaving = false;
    $scope.chartError = "";
    $scope.chartMessage = "";

    function sourceTab(source) {
        var item = $scope.chartSources.find(function (x) { return x.value === source; });
        return item ? item.tab : "organization";
    }

    function chartData(source) {
        var d = $scope.dashboard;
        if (!d) return null;
        switch (source) {
            case "committee": return { labels: d.CommitteeLabels, values: d.CommitteeTotals, horizontal: true, label: "Members", color: "#0a4caf", max: Math.max.apply(null, d.CommitteeTotals.concat([1])) };
            case "activeCommittee": return { labels: d.CommitteeLabels, values: d.CommitteeActive, horizontal: true, label: "Active members", color: "#27866a", max: Math.max.apply(null, d.CommitteeTotals.concat([1])) };
            case "registration": return { labels: d.MonthLabels, values: d.MonthTotals, label: "Registrations" };
            case "membership": return { labels: d.MembershipLabels, values: d.MembershipTotals, label: "Members" };
            case "position": return { labels: d.PositionLabels, values: d.PositionTotals, horizontal: true, label: "Members" };
            case "announcement": return { labels: d.AnnouncementLabels, values: d.AnnouncementTotals, label: "Announcements" };
            default: return null;
        }
    }

    $scope.chartSourceLabelFunc = function (source) {
        var item = $scope.chartSources.find(function (x) { return x.value === source; });
        return item ? item.label : "Unknown source";
    };

    $scope.chartHasValuesFunc = function (setting) {
        var data = chartData(setting.chartSource);
        if (!data || !data.values) return false;
        return data.values.some(function (n) { return n > 0; });
    };

    $scope.chartHeightFunc = function (setting) {
        var data = chartData(setting.chartSource);
        return setting.chartType === "bar" && data && data.horizontal
            ? Math.max(250, data.labels.length * 32 + 45) + "px" : "260px";
    };

    var charts = [];
    function drawChart(id, type, labels, values, horizontal, barColor, datasetLabel, axisMax) {
        var element = document.getElementById(id);
        if (!element || typeof Chart === "undefined" || !labels || !values || !$(element).is(":visible")) return;

        if (["bar", "line", "doughnut"].indexOf(type) === -1) return;
        var color = barColor || "#0a4caf";
        var palette = ["#0a4caf", "#27866a", "#e9ad36", "#8395af", "#a6c8ff", "#584eb3"];
        var dataset = {
            label: datasetLabel || "Records",
            data: values,
            backgroundColor: type === "doughnut" ? palette : color
        };

        if (type === "bar") {
            dataset.borderRadius = 4;
            dataset.maxBarThickness = 16;
        } else if (type === "line") {
            dataset.borderColor = color;
            dataset.borderWidth = 2;
            dataset.pointRadius = 3;
            dataset.pointHoverRadius = 5;
            dataset.pointBackgroundColor = color;
            dataset.tension = 0.25;
            dataset.fill = false;
        }

        var options = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: type === "doughnut", position: "bottom", labels: { boxWidth: 10, usePointStyle: true, font: { size: 11 } } } }
        };

        if (type === "doughnut") {
            options.cutout = "65%";
        } else if (type === "bar" && horizontal) {
            options.indexAxis = "y";
            options.scales = {
                x: { beginAtZero: true, suggestedMax: axisMax, ticks: { precision: 0, font: { size: 11 } }, grid: { color: "#e9edf4" } },
                y: { grid: { display: false }, ticks: { autoSkip: false, font: { size: 11 } } }
            };
        } else {
            options.indexAxis = "x";
            options.scales = {
                y: { beginAtZero: true, suggestedMax: axisMax, ticks: { precision: 0 }, grid: { color: "#e9edf4" } },
                x: { grid: { display: false } }
            };
        }

        var chart = new Chart(element, {
            type: type,
            data: { labels: labels, datasets: [dataset] },
            options: options
        });
        charts.push(chart);
    }

    function destroyAnalytics() {
        charts.forEach(function (chart) { chart.destroy(); });
        charts = [];
    }

    function renderAnalytics() {
        $timeout(function () {
            if (!$scope.dashboard) return;
            destroyAnalytics();
            $scope.visibleCharts.forEach(function (setting) {
                var data = chartData(setting.chartSource);
                if (!data || !$scope.chartHasValuesFunc(setting)) return;
                var type = setting.chartType;
                if (["bar", "line", "doughnut"].indexOf(type) === -1) return;
                drawChart("dashboardChart-" + setting.chartID, type, data.labels, data.values,
                    data.horizontal, data.color, data.label, data.max);
            });
        });
    }

    function refreshAnalytics() {
        destroyAnalytics();
        $scope.visibleCharts = ($scope.dashboard ? $scope.dashboard.ChartSettings : []).filter(function (chart) {
            return sourceTab(chart.chartSource) === $scope.analyticsTab;
        });
        renderAnalytics();
    }

    $scope.changeAnalyticsFunc = function (tab) {
        if (["membership", "registrations", "organization"].indexOf(tab) === -1) return;
        $scope.analyticsTab = tab;
        refreshAnalytics();
    };

    $scope.openChartEditorFunc = function (chart) {
        if ($scope.chartSaving || $scope.dashboardLoading || !$scope.dashboard) return;
        $scope.chartError = "";
        $scope.chartMessage = "";
        $scope.dashboardChartFormData = chart ? angular.copy(chart) : {
            chartID: 0, chartTitle: "", chartDescription: "", chartType: "bar",
            chartSource: $scope.analyticsTab === "registrations" ? "registration" :
                ($scope.analyticsTab === "organization" ? "position" : "committee")
        };
        $scope.chartEditorOpen = true;
        $timeout(function () {
            var input = document.getElementById("dashboardChartTitle");
            if (input) { input.scrollIntoView({ block: "nearest" }); input.focus(); }
        });
    };

    $scope.closeChartEditorFunc = function () {
        if ($scope.chartSaving) return;
        $scope.chartEditorOpen = false;
        $scope.chartError = "";
    };

    $scope.saveChartFunc = function () {
        if ($scope.chartSaving || $scope.dashboardLoading || !$scope.chartEditorOpen) return;
        $scope.chartSaving = true;
        $scope.chartError = "";
        $scope.chartMessage = "";
        OrgConnectService.SaveDashboardChartFunc($scope.dashboardChartFormData).then(function (response) {
            $scope.chartSaving = false;
            var saved = response.data && response.data.Chart;
            if (!response.data || !response.data.Success || !saved || !saved.chartID) {
                $scope.chartError = "Unable to save chart.";
                return;
            }
            var settings = $scope.dashboard.ChartSettings;
            var index = settings.findIndex(function (chart) { return chart.chartID === saved.chartID; });
            if (index >= 0) settings[index] = saved;
            else settings.push(saved);
            $scope.analyticsTab = sourceTab(saved.chartSource);
            $scope.chartEditorOpen = false;
            $scope.chartMessage = "Chart saved";
            refreshAnalytics();
        }, function (error) {
            $scope.chartSaving = false;
            $scope.chartError = error.data && error.data.Message || "Unable to save chart.";
        });
    };

    $scope.deleteChartFunc = function (chart) {
        if ($scope.chartSaving || $scope.dashboardLoading || !window.confirm("Delete this chart?")) return;
        $scope.chartSaving = true;
        $scope.chartError = "";
        $scope.chartMessage = "";
        OrgConnectService.RemoveDashboardChartFunc(chart.chartID).then(function (response) {
            $scope.chartSaving = false;
            if (!response.data || !response.data.Success) {
                $scope.chartError = "Unable to delete chart.";
                return;
            }
            $scope.dashboard.ChartSettings = $scope.dashboard.ChartSettings.filter(function (x) { return x.chartID !== chart.chartID; });
            if ($scope.chartEditorOpen && $scope.dashboardChartFormData.chartID === chart.chartID) {
                $scope.chartEditorOpen = false;
            }
            $scope.chartMessage = "Chart deleted";
            refreshAnalytics();
        }, function (error) {
            $scope.chartSaving = false;
            $scope.chartError = error.data && error.data.Message || "Unable to delete chart.";
        });
    };

    $scope.changeRecordsFunc = function (tab) {
        $scope.recordTab = tab;
        initTables();
    };
    var dashboardRequest = 0;
    $scope.loadDashboardFunc = function () {
        if ($scope.chartSaving) return;
        var request = ++dashboardRequest;
        $scope.dashboardLoading = true;
        $scope.dashboardError = "";
        $q.all([
            OrgConnectService.GetDashboardDataFunc($scope.dashboardYear),
            OrgConnectService.GetCardDataFunc(),
            OrgConnectService.DashboardBarDataFunc($scope.dashboardYear),
            OrgConnectService.DashboardDonutDataFunc()
        ]).then(function (returnedData) {
            if (request !== dashboardRequest) return;
            $scope.dashboardLoading = false;

            var records = returnedData[0].data;
            var cards = returnedData[1].data;
            var bars = returnedData[2].data;
            var donuts = returnedData[3].data;

            if (!records || !Array.isArray(records.RecentMembers) || !Array.isArray(records.ChartSettings) ||
                !cards || typeof cards.TotalMembers !== "number" ||
                !bars || !bars.Committee || !bars.Month || !bars.Position ||
                !donuts || !donuts.Membership || !donuts.Announcement) {
                $scope.dashboardError = "The server did not return dashboard data. Sign in again or retry.";
                return;
            }
            // Preserve the existing Razor bindings and Chart.js layout.
            records.Cards = cards;
            records.CommitteeLabels = bars.Committee.BarLabel;
            records.CommitteeTotals = bars.Committee.BarData[0];
            records.CommitteeActive = bars.Committee.BarData[1];
            records.MonthLabels = bars.Month.BarLabel;
            records.MonthTotals = bars.Month.BarData[0];
            records.PositionLabels = bars.Position.BarLabel;
            records.PositionTotals = bars.Position.BarData[0];
            records.MembershipLabels = donuts.Membership.DonutLabels;
            records.MembershipTotals = donuts.Membership.DonutData;
            records.AnnouncementLabels = donuts.Announcement.DonutLabels;
            records.AnnouncementTotals = donuts.Announcement.DonutData;

            destroyTables();
            $scope.dashboardTablesReady = false;
            // Let Angular remove old repeated rows before assigning the new records.
            $timeout(function () {
                if (request !== dashboardRequest) return;
                $scope.dashboard = records;
                $scope.dashboardYear = records.Year;
                $scope.dashboardTablesReady = true;
                $scope.dashboardLoading = false;
                refreshAnalytics();
                initTables();
            });
        }, function (error) {
            if (request !== dashboardRequest) return;
            $scope.dashboardLoading = false;
            $scope.dashboardError = error.data && error.data.Message || (error.status === -1 ? "Dashboard request timed out. Check the Visual Studio output and retry." : "Unable to load dashboard data.");
        });
    };
});
