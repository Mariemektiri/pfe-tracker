package com.pfetracker.service;

import com.pfetracker.dto.request.CvVersionCreateRequest;
import com.pfetracker.dto.request.CvVersionUpdateRequest;
import com.pfetracker.dto.response.CvVersionResponse;
import com.pfetracker.entity.CvVersion;
import com.pfetracker.repository.CvVersionRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CvVersionService {

    private final CvVersionRepository cvVersions;

    CvVersionService(CvVersionRepository cvVersions) {
        this.cvVersions = cvVersions;
    }

    public List<CvVersionResponse> list(String userId) {
        return cvVersions.findByUserIdOrderByUpdatedAtDesc(userId).stream().map(CvVersionResponse::from).toList();
    }

    public CvVersionResponse get(String userId, String id) {
        return CvVersionResponse.from(owned(userId, id));
    }

    @Transactional
    public CvVersionResponse create(String userId, CvVersionCreateRequest request) {
        return CvVersionResponse.from(
                cvVersions.saveAndFlush(new CvVersion(userId, request.name(), request.content())));
    }

    @Transactional
    public CvVersionResponse update(String userId, String id, CvVersionUpdateRequest request) {
        CvVersion cv = owned(userId, id);
        Patch.apply(request.name(), cv::setName);
        Patch.apply(request.content(), cv::setContent);
        cv.touch();
        return CvVersionResponse.from(cvVersions.saveAndFlush(cv));
    }

    @Transactional
    public void delete(String userId, String id) {
        if (cvVersions.deleteByIdAndUserId(id, userId) == 0) throw ApiException.notFound();
    }

    private CvVersion owned(String userId, String id) {
        return cvVersions.findByIdAndUserId(id, userId).orElseThrow(ApiException::notFound);
    }
}
