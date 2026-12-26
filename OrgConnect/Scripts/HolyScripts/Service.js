app.service("OrgConnectService", function ($http) {
    var token = document.querySelector('input[name="__RequestVerificationToken"]');
    $http.defaults.headers.post.RequestVerificationToken = token ? token.value : "";


    this.GetLayoutDataFunc = function () {
        return $http.get("/Main/GetLayoutData", { timeout: 15000 });
    };

    this.LogoutFunc = function () {
        return $http.post("/Main/Logout", {});
    };

    this.GetMembersFunc = function () {
        return $http.get("/Main/GetMembers");
    };

    this.GetRegistrationDataFunc = function (adminMode) {
        return $http.get("/Main/GetRegistrationData", { params: { adminMode: adminMode } });
    };

    this.CreateMemberFunc = function (userData) {
        var response = $http({
            method: "post",
            url: "/Main/CreateMember",
            data: userData
        });
        return response;
    };

    this.UpdateMemberFunc = function (userData) {
        var response = $http({
            method: "post",
            url: "/Main/UpdateMember",
            data: userData
        });
        return response;
    };

    this.RemoveMemberFunc = function (memberID) {
        var response = $http({
            method: "post",
            url: "/Main/RemoveMember",
            params: {
                memberID: memberID
            }
        });
        return response;
    };

    this.LoginFunc = function (username, password) {
        return $http.post("/Main/Login", { username: username, password: password });
    };
    this.GetMembershipStatusesFunc = function () {
        return $http.get("/Main/GetMembershipStatuses");
    };
    this.GetCMSDataFunc = function () {
        return $http.get("/Main/GetCMSData", { timeout: 30000 });
    };
    this.SaveDashboardChartFunc = function (chart) {
        return $http.post("/Main/SaveDashboardChart", chart);
    };
    this.RemoveDashboardChartFunc = function (chartID) {
        return $http.post("/Main/RemoveDashboardChart", { chartID: chartID });
    };
    this.GetCardDataFunc = function () {
        return $http.get("/Main/GetCardData", { timeout: 30000 });
    };
    this.DashboardBarDataFunc = function (year) {
        return $http.get("/Main/DashboardBarData", { params: { year: year }, timeout: 30000 });
    };
    this.DashboardDonutDataFunc = function () {
        return $http.get("/Main/DashboardDonutData", { timeout: 30000 });
    };
    this.GetDashboardDataFunc = function (year) {
        return $http.get("/Main/GetDashboardData", { params: { year: year }, timeout: 30000 });
    };
    this.RemoveCMSRecordFunc = function (type, id) {
        return $http.post("/Main/RemoveCMSRecord", { type: type, id: id });
    };
    this.SavePageFunc = function (data) {
        return $http.post("/Main/SavePage", data);
    };
    this.SaveAnnouncementFunc = function (data) {
        return $http.post("/Main/SaveAnnouncement", data);
    };
    this.SaveCommitteeFunc = function (data) {
        return $http.post("/Main/SaveCommittee", data);
    };
    this.SavePositionFunc = function (data) {
        return $http.post("/Main/SavePosition", data);
    };
    this.SaveAssignmentFunc = function (data) {
        return $http.post("/Main/SaveAssignment", data);
    };
    this.SaveSettingsFunc = function (data) {
        return $http.post("/Main/SaveSettings", data);
    };
});
