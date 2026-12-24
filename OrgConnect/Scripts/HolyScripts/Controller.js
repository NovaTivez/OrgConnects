app.controller("OrgConnectController", function ($scope, OrgConnectService, $timeout) {

    $scope.userarray = [];
    $scope.adminMode = false;
    $scope.accountActive = 1;
    $scope.membershipStatusID = 0;
    $scope.isEditing = false;
    $scope.editingIndex = -1;


    function destroyTables() {
        if (typeof DataTable === "undefined") return;
        angular.forEach(document.querySelectorAll("table.org-datatable"), function (table) {
            if (DataTable.isDataTable(table)) new DataTable(table, { retrieve: true }).destroy();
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
                    language: { emptyTable: "No records available.", zeroRecords: "No matching records found." }
                };
                if (table.classList.contains("has-actions")) options.columnDefs = [{ targets: -1, orderable: false, searchable: false }];
                new DataTable(table, options);
            });
        });
    }
    $scope.statusClassFunc = function (status) {
        return status === "Active" || status === "Published" ? "good-status" :
            status === "Draft" || status === "Pending" ? "waiting-status" : "other-status";
    };
    $scope.viewMemberFunc = function (user) {
        Swal.fire({
            title: user.FName + " " + user.LName, text: user.MemberID + " | " + user.Username + " | " +
                user.Email + " | " + user.ContactNumber + " | " + user.Committee + " | " + user.Position + " | " + user.Status,
            icon: "info"
        });
    };
    $scope.filterMembersFunc = function () {
        var table = document.getElementById("memberTable");
        if (!table || typeof DataTable === "undefined" || !DataTable.isDataTable(table)) return;
        var dataTable = new DataTable(table, { retrieve: true });
        dataTable.column(5).search($scope.committeeFilter || "", { exact: true });
        dataTable.column(7).search($scope.statusFilter || "", { exact: true }).draw();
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
            $scope.SweetAlertError("Could not load committees and roles.");
        });
    };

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
            destroyTables();
            $scope.userarray = returnedData.data;
            $scope.committeeFilter = "";
            $scope.statusFilter = "";
            initTables();
            $scope.clearRegistrationFunc();
        }, function () {
            $scope.SweetAlertError("Could not load members.");
        });
    };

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
                $scope.SweetAlertSuccess("Registration completed. You can now log in.");
                return;
            }
            if (!angular.isArray(returnedData.data)) {
                $scope.SweetAlertError(returnedData.data && returnedData.data.Message);
                return;
            }
            destroyTables();
            $scope.userarray = returnedData.data;
            $scope.committeeFilter = "";
            $scope.statusFilter = "";
            initTables();
            $scope.clearRegistrationFunc(registrationForm);
            $scope.SweetAlertSuccess(isUpdating ? "Member updated." : "Member registered.");
        }, function (error) {
            $scope.isSaving = false;
            $scope.SweetAlertError(error.data && error.data.Message || "Could not save the member.");
        });
    };

    // Edit member
    $scope.editFunc = function (userindex, registrationForm) {
        if ($scope.isSaving || $scope.isDeleting || !$scope.userarray[userindex]) {
            return;
        }
        var user = $scope.userarray[userindex];
        $scope.isEditing = true;
        var registrationCard = document.getElementById("registrationEditor");
        if (registrationCard) registrationCard.scrollIntoView({ behavior: "smooth", block: "start" });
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

    $scope.deleteFunc = function (userindex) {
        if ($scope.isSaving || $scope.isDeleting) {
            return;
        }
        var user = $scope.userarray[userindex];
        if (!user || !window.confirm("Deactivate " + user.FName + " " + user.LName + " and disable their account?")) {
            return;
        }

        $scope.isDeleting = true;
        OrgConnectService.RemoveMemberFunc(user.DatabaseID).then(function (returnedData) {
            $scope.isDeleting = false;
            if (!angular.isArray(returnedData.data)) {
                $scope.SweetAlertError(returnedData.data && returnedData.data.Message);
                return;
            }
            destroyTables();
            $scope.userarray = returnedData.data;
            $scope.committeeFilter = "";
            $scope.statusFilter = "";
            initTables();
            $scope.clearRegistrationFunc();
            $scope.SweetAlertSuccess("Member deactivated.");
        }, function (error) {
            $scope.isDeleting = false;
            $scope.SweetAlertError(error.data && error.data.Message || "Could not deactivate the member.");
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

        if (loginForm.$invalid) {
            $scope.SweetAlertError("Please enter a valid username and password.");
            return;
        }

        if ($scope.loginSaving) return;
        $scope.loginSaving = true;
        OrgConnectService.LoginFunc($scope.loginUsername, $scope.loginPassword).then(function (returnedData) {
            window.location.href = returnedData.data.Redirect;
        }, function (error) {
            $scope.loginSaving = false;
            $scope.SweetAlertError(error.data && error.data.Message || "Login failed.");
        });
    };

    $scope.clearLoginFunc = function (loginForm) {
        $scope.loginUsername = "";
        $scope.loginPassword = "";
        $scope.loginSubmitted = false;

        if (loginForm) {
            loginForm.$setPristine();
            loginForm.$setUntouched();
        }
    };

    $scope.registrationRedirectFunc = function () {
        window.location.href = "/Main/RegistrationPage";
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
            OrgConnectService.GetCMSDataFunc().then(function (returnedData) {
                $scope.memberStatuses = returnedData.data.MembershipStatuses;
            });
        }
    };

    $scope.cmsTab = "pages";
    $scope.committeeTab = "committees";
    $scope.changeCommitteeTabFunc = function (tab) {
        $scope.committeeTab = tab;
        initTables();
    };
    $scope.pageKey = "home";
    $scope.changeCMSTabFunc = function (tab) {
        $scope.cmsTab = tab;
        initTables();
    };
    $scope.loadCMSFunc = function (tab) {
        if (tab) $scope.cmsTab = tab;
        OrgConnectService.GetCMSDataFunc().then(function (returnedData) {
            destroyTables();
            $scope.cms = returnedData.data;
            initTables();
            $scope.selectPageFunc();
            $scope.settingsFormData = angular.copy($scope.cms.Settings || { officeStartDay: 1, officeEndDay: 5, StartTime: "08:00", EndTime: "17:00" });
            $scope.newAnnouncementFunc();
            $scope.committeeFormData = { isActive: 1 };
            $scope.positionFormData = {};
            $scope.assignmentFormData = { isActive: 1, hasAdminAccess: 0 };
        }, $scope.requestErrorFunc);
    };
    $scope.requestErrorFunc = function (error) {
        $scope.cmsSaving = false;
        $scope.SweetAlertError(error.data && error.data.Message || "The request could not be completed.");
    };
    $scope.selectPageFunc = function () {
        var selected = ($scope.cms.Pages || []).find(function (page) { return page.pageKey === $scope.pageKey; });
        $scope.pageFormData = angular.copy(selected || { pageKey: $scope.pageKey });
    };
    $scope.newAnnouncementFunc = function () {
        var draft = $scope.cms.AnnouncementStatuses.find(function (item) { return item.statusName === "Draft"; });
        $scope.announcementFormData = { announcementStatusID: draft ? draft.announcementStatusID : 0 };
    };
    $scope.editCMSFunc = function (name, item) {
        $scope[name] = angular.copy(item);
    };
    $scope.saveCMSFunc = function (name, data) {
        if ($scope.cmsSaving) return;
        $scope.cmsSaving = true;
        OrgConnectService["Save" + name + "Func"](data).then(function () {
            $scope.cmsSaving = false;
            $scope.SweetAlertSuccess("Changes saved.");
            $scope.loadCMSFunc();
        }, $scope.requestErrorFunc);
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

    $scope.dashboardYear = new Date().getFullYear();
    $scope.analyticsTab = "membership";
    $scope.recordTab = "members";
    var charts = [];
    function drawChart(id, type, labels, values, horizontal, color) {
        var element = document.getElementById(id);
        if (!element || typeof Chart === "undefined") return;
        var palette = ["#0a4caf", "#27866a", "#e9ad36", "#8395af", "#a6c8ff", "#584eb3"];
        var chart = new Chart(element, {
            type: type,
            data: {
                labels: labels, datasets: [{
                    label: "Members / records", data: values,
                    backgroundColor: type === "bar" ? (color || "#0a4caf") : palette
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, indexAxis: horizontal ? "y" : "x",
                plugins: { legend: { display: type !== "bar", position: "bottom" } },
                scales: type === "bar" ? (horizontal ? { x: { beginAtZero: true, ticks: { precision: 0 } } } :
                    { y: { beginAtZero: true, ticks: { precision: 0 } } }) : {}
            }
        });
        charts.push(chart);
    }
    function renderAnalytics() {
        $timeout(function () {
            if (!$scope.dashboard) return;
            charts.forEach(function (chart) { chart.destroy(); });
            charts = [];
            var d = $scope.dashboard;
            if ($scope.analyticsTab === "membership") {
                drawChart("committeeChart", "bar", d.CommitteeLabels, d.CommitteeTotals, true);
                drawChart("activeChart", "bar", d.CommitteeLabels, d.CommitteeActive, true, "#27866a");
                drawChart("monthChart", "bar", d.MonthLabels, d.MonthTotals);
                drawChart("statusChart", "doughnut", d.MembershipLabels, d.MembershipTotals);
            } else {
                drawChart("positionChart", "bar", d.PositionLabels, d.PositionTotals, true);
                drawChart("announcementChart", "pie", d.AnnouncementLabels, d.AnnouncementTotals);
            }
        });
    }
    $scope.changeAnalyticsFunc = function (tab) {
        $scope.analyticsTab = tab;
        renderAnalytics();
    };
    $scope.changeRecordsFunc = function (tab) {
        $scope.recordTab = tab;
        initTables();
    };
    var dashboardRequest = 0;
    $scope.loadDashboardFunc = function () {
        var request = ++dashboardRequest;
        $scope.dashboardLoading = true;
        $scope.dashboardError = "";
        OrgConnectService.GetDashboardDataFunc($scope.dashboardYear).then(function (returnedData) {
            if (request !== dashboardRequest) return;
            destroyTables();
            $scope.dashboard = returnedData.data;
            $scope.dashboardYear = returnedData.data.Year;
            $scope.dashboardLoading = false;
            renderAnalytics();
            initTables();
        }, function (error) {
            if (request !== dashboardRequest) return;
            $scope.dashboardLoading = false;
            $scope.dashboardError = error.data && error.data.Message || "Unable to load dashboard data.";
        });
    };
});
